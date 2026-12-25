/**
 * Explicit Gemini prompt cache for the reading engine (docs/reading-engine/05 §4). Off by default:
 * READING_EXPLICIT_CACHE=1 turns it on once Gemini billing is paid (the free tier has no cachedContents storage).
 *
 * What is cached: the system instruction (persona + method, identical for everyone) plus the first user part, which
 * the engine keeps as the user's base chart (byte-identical across that user's questions). Later calls send
 * `cachedContent` and only the question-specific parts, so those ~3k prefix tokens are billed at the cached rate.
 * With READING_CACHE_LAYOUT=full the first user part is instead the role library plus the user's whole evidence for the
 * day (packs/fullPrefix.ts), shared by every reader and the writer on the same model; `ensurePromptCache` prewarms it.
 *
 * Policy: lazy. A prefix is cached on its READING_EXPLICIT_CACHE_MIN_USES-th use (default 2) inside the TTL, in the
 * background; the call that triggers creation runs uncached and never waits. Any cache error disables caching for that
 * prefix for 10 minutes and the call proceeds without it (the caller retries once uncached if the server rejects it).
 *
 * Lifecycle (docs/reading-engine/20 §8, 21 §1 Q4; R-7): TTL 30 min (READING_EXPLICIT_CACHE_TTL_SECONDS overrides, never
 * above 45 min), sliding: a hit with less than half the TTL left extends it in the background, but never past 45 minutes
 * after the cache was created (Sachin's rule, 2026-12-25: no chart is stored at the provider for more than 45 minutes;
 * MAX_CACHE_LIFE_MS). After that it expires and the next uses create a new one. Every cache is named
 * `aiastra:<prefixHash>` and recorded in the registry (cacheRegistry.ts); before creating, an instance adopts a live
 * registry row for the same prefix, so Lambda instances share one cache. `deleteUserCaches` runs on logout and
 * `sweepLlmCaches` every 45 minutes. Registry failures are logged once and the cache keeps working in memory only.
 */
import { createHash } from 'node:crypto';
import { getGeminiModelsBaseUrl } from '../../config/env.js';
import type { CacheRegistry, CacheRow } from './cacheRegistry.js';

export interface CacheOwner {
  userId?: string | null;
  kundliId?: string | null;
}

interface Entry {
  uses: number;
  name?: string;
  expiresAt?: number;
  /** when the provider cache was created: no extension goes past createdAt + MAX_CACHE_LIFE_MS */
  createdAt?: number;
  creating?: Promise<void>;
  extending?: Promise<void>;
  disabledUntil?: number;
  /** registry already asked once for a cache made by another instance */
  looked?: boolean;
  touchedAt?: number;
  owner: CacheOwner;
}

const entries = new Map<string, Entry>();
const MAX_ENTRIES = 2000;
const DISPLAY_PREFIX = 'aiastra:';
const PROVIDER = 'gemini';
const TOUCH_EVERY_MS = 60_000;
const REGISTRY_RETRY_MS = 5 * 60_000;
/** The rule (2026-12-25): nothing stays stored at the provider for more than 45 minutes after it was created. */
export const MAX_CACHE_LIFE_MS = 45 * 60_000;

export function explicitCacheEnabled(): boolean {
  return process.env.READING_EXPLICIT_CACHE?.trim() === '1';
}
function minUses(): number {
  const n = Number(process.env.READING_EXPLICIT_CACHE_MIN_USES);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 2;
}
function ttlSeconds(): number {
  const n = Number(process.env.READING_EXPLICIT_CACHE_TTL_SECONDS);
  return Number.isFinite(n) && n >= 60 ? Math.min(Math.floor(n), MAX_CACHE_LIFE_MS / 1000) : 1800;
}
/** Seconds a cache created at `createdAt` may still be extended by, or 0 when it has no life left to give. */
function extendableSeconds(createdAt: number | undefined, now: number): number {
  if (!createdAt) return 0;
  return Math.max(0, Math.min(ttlSeconds(), Math.floor((createdAt + MAX_CACHE_LIFE_MS - now) / 1000)));
}

export function prefixKey(model: string, system: string | undefined, base: string): string {
  return createHash('sha256').update(`${model}\n${system ?? ''}\n${base}`).digest('hex').slice(0, 24);
}

function apiRoot(): string {
  return getGeminiModelsBaseUrl().replace(/\/models\/?$/, '');
}
export function cachedContentsUrl(): string {
  return `${apiRoot()}/cachedContents`;
}
function geminiKey(): string | null {
  return process.env.GEMINI_API_KEY?.trim() || null;
}

export const cacheStats = { created: 0, adopted: 0, hits: 0, misses: 0, extended: 0, errors: 0 };

let cacheOwnerUsedHook: ((owner: CacheOwner) => void) | null = null;
let cacheKeyUsedHook: ((owner: CacheOwner, key: string) => void) | null = null;
let cacheCreatedHook: ((c: CacheCreated) => void) | null = null;

/** One cache created by this instance: its name, prefix key, the create call's time and Gemini's token count. */
export interface CacheCreated {
  name: string;
  key: string;
  ms: number;
  tokens: number | null;
}

/** Registers a callback invoked with the prefix key every time a cache entry is looked up or warmed for an owner (doc 86 leases). */
export function setCacheKeyUsedHook(fn: ((owner: CacheOwner, key: string) => void) | null): void {
  cacheKeyUsedHook = fn;
}

/** Registers a callback invoked after each cache this instance creates (measurement; doc 86). */
export function setCacheCreatedHook(fn: ((c: CacheCreated) => void) | null): void {
  cacheCreatedHook = fn;
}
let userCachesDeletedHook: ((userId: string) => void) | null = null;

/** Registers a callback invoked whenever a prompt cache is accessed or created for an individual (`userId`/`kundliId`). */
export function setCacheOwnerUsedHook(fn: ((owner: CacheOwner) => void) | null): void {
  cacheOwnerUsedHook = fn;
}

/** Registers a callback invoked whenever `deleteUserCaches(userId)` runs (e.g. on logout or profile update). */
export function setUserCachesDeletedHook(fn: ((userId: string) => void) | null): void {
  userCachesDeletedHook = fn;
}

export function clearPromptCache(): void {
  entries.clear();
  for (const k of Object.keys(cacheStats) as Array<keyof typeof cacheStats>) cacheStats[k] = 0;
}

// ---------------------------------------------------------------- registry (best effort)

let registryOverride: CacheRegistry | null | undefined;
let defaultRegistry: Promise<CacheRegistry> | undefined;
let registryDownUntil = 0;
let registryWarned = false;

/** Test seam / no-DB mode: use this registry (null = none, memory only); undefined restores the Prisma registry. */
export function setCacheRegistry(r: CacheRegistry | null | undefined): void {
  registryOverride = r;
  registryDownUntil = 0;
  registryWarned = false;
}

async function registry(): Promise<CacheRegistry | null> {
  if (registryOverride !== undefined) return registryOverride;
  defaultRegistry ??= Promise.all([import('../../lib/prisma.js'), import('./cacheRegistry.js')]).then(([p, r]) => r.prismaCacheRegistry(p.prisma));
  return defaultRegistry;
}

/** Runs a registry call; on failure logs once, pauses the registry for 5 minutes and returns `fallback`. */
async function reg<T>(op: string, fallback: T, fn: (r: CacheRegistry) => Promise<T>): Promise<T> {
  if (Date.now() < registryDownUntil) return fallback;
  try {
    const r = await registry();
    return r ? await fn(r) : fallback;
  } catch (err) {
    registryDownUntil = Date.now() + REGISTRY_RETRY_MS;
    if (!registryWarned) {
      registryWarned = true;
      console.warn(JSON.stringify({ msg: 'llm cache registry unavailable; continuing in memory only', op, error: (err as Error).message.slice(0, 200) }));
    }
    return fallback;
  }
}

/** True when the registry answers (used by the sweeper: no orphan reconcile without it). */
async function registryUp(): Promise<boolean> {
  return reg('ping', false, async (r) => {
    await r.liveNames();
    return true;
  });
}

// ---------------------------------------------------------------- Gemini cachedContents calls

/** A provider delete that failed with an HTTP status (kept so the caller can read the status, not parse a message). */
export class CacheDeleteError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

async function geminiDelete(name: string, apiKey: string): Promise<void> {
  const res = await fetch(`${apiRoot()}/${name}`, {
    method: 'DELETE',
    headers: { 'x-goog-api-key': apiKey },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok && res.status !== 404) throw new CacheDeleteError(res.status);
}

/**
 * True when a failed delete means the region is already gone (doc 66 replay run 2: 15 expired regions answered HTTP 403
 * and their rows were retried for ever): HTTP 403 or 404 on a region whose row is past `expires_at`. A 403 on a live
 * region stays an error (a key or permission problem).
 */
export function goneOnDelete(err: unknown, expiresAt: Date | null | undefined, now: Date = new Date()): boolean {
  const status = err instanceof CacheDeleteError ? err.status : Number(/HTTP (\d{3})/.exec((err as Error)?.message ?? '')?.[1]);
  return (status === 403 || status === 404) && Boolean(expiresAt) && expiresAt!.getTime() <= now.getTime();
}

async function geminiExtend(name: string, apiKey: string, ttlSec: number): Promise<string | undefined> {
  const res = await fetch(`${apiRoot()}/${name}?updateMask=ttl`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({ ttl: `${ttlSec}s` }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as { expireTime?: string; error?: { message?: string } };
  if (!res.ok) throw new Error(json.error?.message ?? `HTTP ${res.status}`);
  return json.expireTime;
}

interface ListedCache {
  name: string;
  displayName?: string;
  createTime?: string;
}
async function geminiList(apiKey: string): Promise<ListedCache[]> {
  const out: ListedCache[] = [];
  let pageToken = '';
  for (let page = 0; page < 50; page++) {
    const res = await fetch(`${cachedContentsUrl()}?pageSize=100${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`, {
      headers: { 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => ({}))) as { cachedContents?: ListedCache[]; nextPageToken?: string; error?: { message?: string } };
    if (!res.ok) throw new Error(json.error?.message ?? `HTTP ${res.status}`);
    out.push(...(json.cachedContents ?? []));
    if (!json.nextPageToken) break;
    pageToken = json.nextPageToken;
  }
  return out;
}

// ---------------------------------------------------------------- create / adopt / extend

/** Adopt a live cache another instance made for this prefix; else create one when `allowCreate`. */
async function adoptOrCreate(key: string, e: Entry, model: string, system: string | undefined, base: string, apiKey: string, allowCreate: boolean): Promise<void> {
  try {
    const now = Date.now();
    const row = await reg('findLive', null, (r) => r.findLive(key, new Date(now + 60_000)));
    if (row) {
      e.name = row.name;
      e.createdAt = row.createdAt.getTime();
      e.expiresAt = Math.min(row.expiresAt.getTime(), e.createdAt + MAX_CACHE_LIFE_MS);
      e.touchedAt = now;
      cacheStats.adopted += 1;
      void reg('touch', undefined, (r) => r.touch(row.name, new Date(now)));
      return;
    }
    if (!allowCreate) return;
    const body = {
      model: `models/${model}`,
      displayName: `${DISPLAY_PREFIX}${key}`,
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents: [{ role: 'user', parts: [{ text: base }] }],
      ttl: `${ttlSeconds()}s`,
    };
    const t0 = Date.now();
    const res = await fetch(`${cachedContentsUrl()}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json()) as { name?: string; expireTime?: string; usageMetadata?: { totalTokenCount?: number }; error?: { message?: string } };
    if (!res.ok || !json.name) throw new Error(json.error?.message ?? `HTTP ${res.status}`);
    const created = Date.now();
    if (cacheCreatedHook) {
      try {
        cacheCreatedHook({ name: json.name, key, ms: created - t0, tokens: json.usageMetadata?.totalTokenCount ?? null });
      } catch {
        // measurement only
      }
    }
    e.name = json.name;
    e.createdAt = created;
    e.expiresAt = json.expireTime ? Date.parse(json.expireTime) : created + ttlSeconds() * 1000;
    e.touchedAt = created;
    cacheStats.created += 1;
    const entry: CacheRow = {
      name: json.name,
      provider: PROVIDER,
      userId: e.owner.userId ?? null,
      kundliId: e.owner.kundliId ?? null,
      prefixHash: key,
      model,
      createdAt: new Date(created),
      lastUsedAt: new Date(created),
      expiresAt: new Date(e.expiresAt),
      deletedAt: null,
      deleteError: null,
    };
    await reg('record', undefined, (r) => r.record(entry));
  } catch (err) {
    e.disabledUntil = Date.now() + 10 * 60_000;
    cacheStats.errors += 1;
    console.warn(JSON.stringify({ msg: 'reading prompt cache create failed; continuing uncached', key, error: (err as Error).message.slice(0, 200) }));
  } finally {
    e.creating = undefined;
  }
}

async function extend(e: Entry, name: string, apiKey: string): Promise<void> {
  try {
    const ttlSec = extendableSeconds(e.createdAt, Date.now());
    if (ttlSec < 60) return; // at the 45-minute limit: let it expire
    const expireTime = await geminiExtend(name, apiKey, ttlSec);
    const at = expireTime ? Date.parse(expireTime) : Date.now() + ttlSec * 1000;
    if (e.name === name) e.expiresAt = at;
    cacheStats.extended += 1;
    await reg('touch', undefined, (r) => r.touch(name, new Date(), new Date(at)));
  } catch (err) {
    cacheStats.errors += 1;
    console.warn(JSON.stringify({ msg: 'reading prompt cache ttl extend failed', name, error: (err as Error).message.slice(0, 200) }));
  } finally {
    e.extending = undefined;
  }
}

/**
 * The cachedContent name to use for this prefix, or null (call uncached). Never waits for creation, adoption or extension.
 * `base` is the first user part; `system` the system instruction; `owner` who the cache belongs to (logout deletes it).
 */
function entryFor(key: string, owner: CacheOwner): Entry {
  let e = entries.get(key);
  if (!e) {
    if (entries.size >= MAX_ENTRIES) entries.delete(entries.keys().next().value as string);
    e = { uses: 0, owner: {} };
    entries.set(key, e);
  }
  if (owner.userId) e.owner.userId = owner.userId;
  if (owner.kundliId) e.owner.kundliId = owner.kundliId;
  if (cacheKeyUsedHook && (e.owner.userId || e.owner.kundliId)) {
    try {
      cacheKeyUsedHook(e.owner, key);
    } catch {
      // never break a cache lookup
    }
  }
  return e;
}

function notifyCacheOwnerUsed(owner: CacheOwner): void {
  if ((owner.userId || owner.kundliId) && cacheOwnerUsedHook) {
    try {
      cacheOwnerUsedHook(owner);
    } catch {
      // never break a cache lookup
    }
  }
}

const isLive = (e: Entry, now = Date.now()): boolean => !!(e.name && e.expiresAt && e.expiresAt - 60_000 > now);

/**
 * Prewarm (full layout, doc 13 Track B): adopt or create the cache for this prefix now, without waiting for its second
 * use. Resolves to the cache name, or null when caching is off, disabled after an error, or creation failed. Callers
 * that must not wait (the answer path) do not await it; a call made meanwhile simply goes uncached.
 */
export async function ensurePromptCache(model: string, system: string | undefined, base: string, owner: CacheOwner = {}): Promise<string | null> {
  const apiKey = geminiKey();
  if (!explicitCacheEnabled() || !base || !apiKey) return null;
  const key = prefixKey(model, system, base);
  const e = entryFor(key, owner);
  // at most two rounds: an adopt-only lookup already in flight, then our own create
  for (let round = 0; round < 2; round++) {
    if (isLive(e)) return e.name!;
    if (e.disabledUntil && e.disabledUntil > Date.now()) return null;
    if (!e.creating) {
      e.looked = true;
      e.creating = adoptOrCreate(key, e, model, system, base, apiKey, true);
    }
    await e.creating;
  }
  return isLive(e) ? e.name! : null;
}

export function cacheNameFor(model: string, system: string | undefined, base: string, apiKey: string, owner: CacheOwner = {}, opts: { create?: boolean } = {}): string | null {
  if (!explicitCacheEnabled() || !base) return null;
  const key = prefixKey(model, system, base);
  const e = entryFor(key, owner);
  notifyCacheOwnerUsed(e.owner);
  const now = Date.now();
  if (isLive(e, now)) {
    cacheStats.hits += 1;
    e.uses += 1;
    const name = e.name!;
    // extend only while the new expiry would be later than the current one and inside the 45-minute life
    if (!e.extending && e.expiresAt! - now < (ttlSeconds() * 1000) / 2 && now + extendableSeconds(e.createdAt, now) * 1000 > e.expiresAt! + 60_000) {
      e.touchedAt = now;
      e.extending = extend(e, name, apiKey);
    } else if (!e.touchedAt || now - e.touchedAt > TOUCH_EVERY_MS) {
      e.touchedAt = now;
      void reg('touch', undefined, (r) => r.touch(name, new Date(now)));
    }
    return name;
  }
  cacheStats.misses += 1;
  e.uses += 1;
  if (e.name) e.name = undefined; // expired
  if (!e.creating && (!e.disabledUntil || e.disabledUntil < now)) {
    const allowCreate = opts.create !== false && e.uses >= minUses();
    // first sighting on this instance: ask the registry whether another instance already cached this prefix
    if (allowCreate || !e.looked) {
      e.looked = true;
      e.creating = adoptOrCreate(key, e, model, system, base, apiKey, allowCreate);
    }
  }
  return null;
}

/** The server rejected a cache name (expired, deleted): forget it so the next call recreates or goes uncached. */
export function invalidateCache(model: string, system: string | undefined, base: string): void {
  const e = entries.get(prefixKey(model, system, base));
  if (e) {
    e.name = undefined;
    e.expiresAt = undefined;
  }
}

function forgetName(name: string): void {
  for (const e of entries.values()) {
    if (e.name === name) {
      e.name = undefined;
      e.expiresAt = undefined;
    }
  }
}

/** Test seam: wait for any background creation or extension. */
export async function settlePromptCache(): Promise<void> {
  await Promise.all([...entries.values()].flatMap((e) => [e.creating, e.extending]).filter(Boolean));
}

// ---------------------------------------------------------------- logout + sweeper

/**
 * Delete one cache at Gemini (404 counts as deleted) and mark its row. A 403 or 404 on a region past its `expiresAt`
 * also counts as deleted (the provider already dropped it). Returns false when the delete failed.
 */
async function deleteOne(name: string, apiKey: string, expiresAt?: Date | null): Promise<boolean> {
  forgetName(name);
  try {
    await geminiDelete(name, apiKey);
    await reg('markDeleted', undefined, (r) => r.markDeleted(name, new Date()));
    return true;
  } catch (err) {
    if (goneOnDelete(err, expiresAt)) {
      await reg('markDeleted', undefined, (r) => r.markDeleted(name, new Date()));
      return true;
    }
    const msg = (err as Error).message.slice(0, 200);
    await reg('markDeleteError', undefined, (r) => r.markDeleteError(name, msg));
    console.warn(JSON.stringify({ msg: 'llm cache delete failed; the sweeper retries', name, error: msg }));
    return false;
  }
}

/**
 * Deletes the caches of these prefix keys now (doc 86: a build's caches when its last lease is released). A create in
 * flight is awaited first, so no cache appears after its delete. The name is this instance's, else the registry's live
 * row. A failed delete keeps the row live with its error and moves `last_used_at` to the epoch, so the next
 * `llm-cache-sweep` deletes it. Never throws.
 */
export async function deleteCachesByKey(keys: Iterable<string>, now: Date = new Date()): Promise<{ deleted: number; failed: number; names: string[] }> {
  const out = { deleted: 0, failed: 0, names: [] as string[] };
  const apiKey = geminiKey();
  for (const key of new Set(keys)) {
    const e = entries.get(key);
    try {
      if (e?.creating) await e.creating;
    } catch {
      // a failed create leaves nothing to delete
    }
    const live = await reg('findLive', null as CacheRow | null, (r) => r.findLive(key, now));
    const names = new Set([...(e?.name ? [e.name] : []), ...(live ? [live.name] : [])]);
    if (e) {
      e.name = undefined;
      e.expiresAt = undefined;
    }
    if (!apiKey) continue;
    for (const name of names) {
      out.names.push(name);
      if (await deleteOne(name, apiKey, live?.name === name ? live.expiresAt : null)) out.deleted += 1;
      else {
        out.failed += 1;
        await reg('queueForSweep', undefined, (r) => r.touch(name, new Date(0)));
      }
    }
  }
  return out;
}

/** Evicts in-memory prompt cache entries belonging to an individual (`userId` and/or `kundliId`). */
export function evictPromptCacheMemoryForIndividual(owner: CacheOwner, idleBeforeMs?: number, onlyUsed = false): number {
  if (!owner.userId && !owner.kundliId) return 0;
  let cleared = 0;
  for (const [k, e] of entries.entries()) {
    const match = (owner.userId && e.owner.userId === owner.userId) || (owner.kundliId && e.owner.kundliId === owner.kundliId);
    if (!match) continue;
    if (onlyUsed && idleBeforeMs === undefined && e.uses === 0) continue;
    if (idleBeforeMs !== undefined && e.touchedAt && e.touchedAt > idleBeforeMs) continue;
    entries.delete(k);
    cleared += 1;
  }
  return cleared;
}

/**
 * Recycles/deletes explicit Gemini prompt caches + `llm_cache_entries` + in-memory entries for one individual (`userId`/`kundliId`).
 * When `opts.idleMs` is set, only entries whose `last_used_at <= now - idleMs` are deleted; when omitted or 0, all live caches
 * for that individual are deleted immediately (or only used entries when `opts.onlyUsed` is true).
 */
export async function deleteIndividualCaches(
  owner: CacheOwner,
  opts: { idleMs?: number; onlyUsed?: boolean; now?: Date } = {},
): Promise<{ deleted: number; failed: number; memoryCleared: number }> {
  if (!owner.userId && !owner.kundliId) return { deleted: 0, failed: 0, memoryCleared: 0 };
  const now = opts.now ?? new Date();
  const idleBefore = opts.idleMs && opts.idleMs > 0 ? new Date(now.getTime() - opts.idleMs) : undefined;
  const onlyUsed = opts.onlyUsed ?? false;
  const unusedNamesOnInstance = new Set<string>();
  for (const e of entries.values()) {
    const match = (owner.userId && e.owner.userId === owner.userId) || (owner.kundliId && e.owner.kundliId === owner.kundliId);
    if (match && e.name && e.uses === 0) {
      unusedNamesOnInstance.add(e.name);
    }
  }
  const listed = await reg('listByIndividual', [] as CacheRow[], (r) => r.listByIndividual(owner, idleBefore));
  const expiresOf = new Map(listed.map((r) => [r.name, r.expiresAt] as const));
  const names = new Set(listed.map((r) => r.name).filter((name) => !(onlyUsed && !idleBefore && unusedNamesOnInstance.has(name))));
  for (const e of entries.values()) {
    const match = (owner.userId && e.owner.userId === owner.userId) || (owner.kundliId && e.owner.kundliId === owner.kundliId);
    if (!match || !e.name) continue;
    if (onlyUsed && !idleBefore && e.uses === 0) continue;
    if (idleBefore && e.touchedAt && e.touchedAt > idleBefore.getTime()) continue;
    names.add(e.name);
  }
  const memoryCleared = evictPromptCacheMemoryForIndividual(owner, idleBefore?.getTime(), onlyUsed);
  const apiKey = geminiKey();
  if (!apiKey || !names.size) return { deleted: 0, failed: 0, memoryCleared };
  let deleted = 0;
  let failed = 0;
  for (const name of names) (await deleteOne(name, apiKey, expiresOf.get(name))) ? (deleted += 1) : (failed += 1);
  return { deleted, failed, memoryCleared };
}

/** Logout: delete every live cache of this user (registry rows plus this instance's memory). Never throws. */
export async function deleteUserCaches(userId: string): Promise<{ deleted: number; failed: number }> {
  const apiKey = geminiKey();
  if (!userId) return { deleted: 0, failed: 0 };
  if (userCachesDeletedHook) {
    try {
      userCachesDeletedHook(userId);
    } catch {
      // never break logout cache cleanup
    }
  }
  if (!apiKey) {
    evictPromptCacheMemoryForIndividual({ userId });
    return { deleted: 0, failed: 0 };
  }
  const listed = await reg('listByUser', [] as CacheRow[], (r) => r.listByUser(userId));
  const expiresOf = new Map(listed.map((r) => [r.name, r.expiresAt] as const));
  const names = new Set(listed.map((r) => r.name));
  for (const e of entries.values()) if (e.owner.userId === userId && e.name) names.add(e.name);
  evictPromptCacheMemoryForIndividual({ userId });
  let deleted = 0;
  let failed = 0;
  for (const name of names) (await deleteOne(name, apiKey, expiresOf.get(name))) ? (deleted += 1) : (failed += 1);
  if (names.size) console.log(JSON.stringify({ msg: 'llm caches deleted on logout', userId, deleted, failed }));
  return { deleted, failed };
}

export interface SweepResult {
  idleDeleted: number;
  expiredMarked: number;
  orphansDeleted: number;
  failed: number;
  reconciled: boolean;
}

/**
 * Delete caches idle longer than `idleMs` (default 30 min) and mark expired rows; then reconcile against Gemini's list:
 * a cache named `aiastra:*` with no live registry row is an orphan and is deleted, and any cache on the key older than
 * 45 minutes is deleted whatever its name or row (MAX_CACHE_LIFE_MS). Caches made in the last 5 minutes are left alone
 * (their row may still be on its way); without a working registry nothing is reconciled.
 */
export async function sweepLlmCaches(opts: { idleMs?: number; now?: Date } = {}): Promise<SweepResult> {
  const out: SweepResult = { idleDeleted: 0, expiredMarked: 0, orphansDeleted: 0, failed: 0, reconciled: false };
  const apiKey = geminiKey();
  if (!apiKey) return out;
  const now = opts.now ?? new Date();
  const idleBefore = new Date(now.getTime() - (opts.idleMs ?? 30 * 60_000));
  for (const row of await reg('listStale', [] as CacheRow[], (r) => r.listStale(idleBefore, now))) {
    if (row.expiresAt <= now) {
      forgetName(row.name);
      await reg('markDeleted', undefined, (r) => r.markDeleted(row.name, now));
      out.expiredMarked += 1;
    } else if (await deleteOne(row.name, apiKey, row.expiresAt)) out.idleDeleted += 1;
    else out.failed += 1;
  }
  if (!(await registryUp())) return out;
  const live = await reg('liveNames', null as Set<string> | null, (r) => r.liveNames());
  if (!live) return out;
  try {
    const youngest = now.getTime() - 5 * 60_000;
    for (const c of await geminiList(apiKey)) {
      const overAge = Boolean(c.createTime) && Date.parse(c.createTime!) <= now.getTime() - MAX_CACHE_LIFE_MS;
      if (!overAge && (!c.displayName?.startsWith(DISPLAY_PREFIX) || live.has(c.name))) continue;
      if (c.createTime && Date.parse(c.createTime) > youngest) continue;
      if (await deleteOne(c.name, apiKey)) out.orphansDeleted += 1;
      else out.failed += 1;
    }
    out.reconciled = true;
  } catch (err) {
    out.failed += 1;
    console.warn(JSON.stringify({ msg: 'llm cache reconcile failed', error: (err as Error).message.slice(0, 200) }));
  }
  console.log(JSON.stringify({ msg: 'llm cache sweep', ...out }));
  return out;
}
