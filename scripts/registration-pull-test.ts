/**
 * Registration pull test (2026-11-22): does a new registration's chart pull finish and store its data correctly?
 *
 *   npx tsx scripts/registration-pull-test.ts run                 create ONE fake seed user (seed-queue-users pattern),
 *                                                                  enqueue its kundli exactly as sign-up does, run the
 *                                                                  sync worker (runKundliSync) in this process, poll the
 *                                                                  database every 15 s (at most 20 min), then verify
 *   npx tsx scripts/registration-pull-test.ts verify <kundliId>   read-only: stored rows, payload spot checks, manifest
 *   npx tsx scripts/registration-pull-test.ts inspect <idPrefix>  read-only: one existing chart's status and open rows
 *
 * Why in this process and not the deployed `kundli-sync` event: on completion of a new kundli `processOneKundliRow` calls
 * `ensureGeminiCacheForUser`, and staging has CHAT_LLM_PROVIDER=gemini, GEMINI_CACHE_ENABLED=1 and a cache table, so the
 * deployed run would POST a Gemini `cachedContents` (a paid call). Here the Gemini cache and the explicit prompt cache are
 * forced off and the Gemini key is blanked before any module loads; the script refuses to run if either cache still reads
 * as enabled. Engine (calculation Lambda) calls are made with the caller's AWS credentials.
 *
 * Never prints a URL, a token or an env value. The fake user's birth data is fake (all staging rows are QA data).
 */
import { config } from 'dotenv';
import { randomBytes } from 'node:crypto';
config();
process.env.GEMINI_CACHE_ENABLED = '0';
process.env.READING_EXPLICIT_CACHE = '0';
process.env.GEMINI_API_KEY = '';
process.env.KUNDLI_QUEUE_MAX_FETCHES_PER_USER = '4'; // as on the deployed function
delete process.env.AWS_LAMBDA_FUNCTION_NAME;

const { prisma } = await import('../src/lib/prisma.js');
const { isGeminiCacheEnabled } = await import('../src/services/geminiCacheService.js');
const { explicitCacheEnabled } = await import('../src/reading/llm/promptCache.js');
if (isGeminiCacheEnabled() || explicitCacheEnabled()) {
  console.error('refusing: a model cache still reads as enabled');
  process.exit(2);
}
const { hashPassword } = await import('../src/lib/hash.js');
const { enqueueKundliSync } = await import('../src/services/kundliQueueService.js');
const { runKundliSync } = await import('../src/services/kundliSyncWorker.js');
const { chartDataDeps } = await import('../src/reading/chartData/tool.js');
const { loadRegistrationPlan } = await import('../src/reading/chartData/registration.js');
const { loadPipelineInput, computePipeline, readPipelineRow } = await import('../src/reading/pipeline/status.js');
const { readGateFacts, gateView } = await import('../src/reading/prep/gate.js');

const FAKE = { username: 'seeduser-regtest-1122', date_of_birth: '1991-03-15', time_of_birth: '07:20:00', place_of_birth: 'Pune, IN' };
const POLL_MS = 15_000;
const MAX_MS = 20 * 60_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const secs = (t0: number, t: Date | number | null | undefined) => (t == null ? '-' : `${Math.round(((typeof t === 'number' ? t : t.getTime()) - t0) / 1000)} s`);

async function snapshot(kundliId: string) {
  const k = await prisma.kundli.findUnique({
    where: { id: kundliId },
    select: { queue_status: true, queue_started_at: true, queue_completed_at: true, digest_status: true, digest_built_at: true, facts_status: true, last_sync_error: true },
  });
  const byStatus = await prisma.kundliData.groupBy({ by: ['status'], where: { kundli_id: kundliId }, _count: { _all: true } });
  const pipe = await prisma.kundliPipeline.findUnique({ where: { kundli_id: kundliId }, select: { stage: true, verdict: true, done: true, total: true } });
  const read = await readGateFacts(prisma, kundliId, new Date()).catch(() => null);
  const gate = read ? gateView(read.facts, read.row) : null;
  return { k, counts: Object.fromEntries(byStatus.map((r) => [r.status, r._count._all])) as Record<string, number>, pipe, gate };
}

function line(t0: number, s: Awaited<ReturnType<typeof snapshot>>): string {
  const c = s.counts;
  return [
    `t+${secs(t0, Date.now())}`,
    `queue=${s.k?.queue_status} started=${s.k?.queue_started_at ? 'set' : 'null'}`,
    `facts=${s.k?.facts_status} digest=${s.k?.digest_status}`,
    `err=${s.k?.last_sync_error ? s.k.last_sync_error.slice(0, 60) : 'null'}`,
    `rows ready=${c.ready ?? 0} fetching=${c.fetching ?? 0} failed=${c.failed ?? 0} unsupported=${c.unsupported ?? 0}`,
    `pipeline=${s.pipe ? `${s.pipe.stage}/${s.pipe.verdict} ${s.pipe.done}/${s.pipe.total}` : 'none'}`,
    `gate=${s.gate ? `${s.gate.stage}${s.gate.locked ? ` LOCKED(${s.gate.reason})` : ' open'}` : 'n/a'}`,
  ].join('  ');
}

async function run(): Promise<void> {
  const plan = await loadRegistrationPlan(chartDataDeps(prisma));
  const natalIds = plan.requested.filter((t) => t.variantKind !== 'year').map((t) => t.id);
  let created = await prisma.auth.findFirst({ where: { username: FAKE.username }, select: { id: true } });
  if (created) {
    // resume: a first attempt died (database blip) with its lease held; release only this fake kundli's dead lease
    const k = await prisma.kundli.findFirst({ where: { user_id: created.id }, orderBy: { created_at: 'desc' }, select: { id: true, queue_status: true } });
    if (k?.queue_status === 'completed') {
      console.error('refusing: the fake user is already complete (use verify)');
      process.exit(2);
    }
    if (k) await prisma.kundli.update({ where: { id: k.id }, data: { queue_started_at: null } });
    console.log(`RESUME existing fake user ${FAKE.username}${k ? ` kundli=${k.id.slice(0, 8)} (dead lease released)` : ''}`);
  } else {
    // sealed by the client's PII extension when PII_WRITE_MODE=sealed (docs/privacy/02 B1.4), as in seed-queue-users.ts
    created = await prisma.auth.create({
      data: {
        username: FAKE.username,
        email: `${FAKE.username}@example.com`,
        password: await hashPassword(randomBytes(18).toString('base64url')),
        date_of_birth: FAKE.date_of_birth,
        place_of_birth: FAKE.place_of_birth,
        time_of_birth: FAKE.time_of_birth,
        role: 'user',
        is_active: true,
        kundli_added: false,
      },
      select: { id: true },
    });
  }
  // the deployed sweep (every 15 min) skips inactive users: while the test runs, a dead local run cannot leave this fake
  // kundli to the deployed worker, whose first completion would create the Gemini cache (a paid call). Nothing in the
  // sync run itself reads is_active. Restored once the chart is completed (a completed row never makes that call again).
  await prisma.auth.update({ where: { id: created.id }, data: { is_active: false } });
  const t0 = Date.now();
  const kundliId = await enqueueKundliSync(prisma, created.id);
  if (!kundliId) throw new Error('no kundli id');
  console.log(`START ${new Date(t0).toISOString()} user=${FAKE.username} kundli=${kundliId} requested=${plan.requested.length} (natal ${natalIds.length}, annual ${plan.requested.length - natalIds.length}) gate=${plan.gate.length} skipped_unserved=${plan.skipped.length}`);

  let syncDone: number | null = null;
  let syncOutcome: unknown = null;
  const sync = runKundliSync({ prisma }, kundliId).then((o) => {
    syncDone = Date.now();
    syncOutcome = o;
    console.log(`SYNC RETURNED t+${secs(t0, syncDone)} ${JSON.stringify(o)}`);
    return o;
  });

  const seen: Record<string, number> = {};
  const mark = (k: string) => (seen[k] ??= Date.now());
  while (Date.now() - t0 < MAX_MS) {
    let s: Awaited<ReturnType<typeof snapshot>>;
    try {
      s = await snapshot(kundliId);
    } catch (e) {
      console.log(`t+${secs(t0, Date.now())}  poll failed: ${(e as Error).name} ${String((e as Error).message).split('\n').filter((l) => l && !l.includes('render.com')).pop()?.slice(0, 120)}`);
      await sleep(POLL_MS);
      continue;
    }
    console.log(line(t0, s));
    if ((s.counts.ready ?? 0) > 0) mark('first_row_seen');
    if (s.k?.queue_status === 'completed') mark('queue_completed_seen');
    if (s.k?.facts_status === 'ready') mark('facts_ready_seen');
    if (s.k?.digest_status === 'ready') mark('digest_ready_seen');
    if (s.pipe?.stage) mark(`pipeline_${s.pipe.stage}_seen`);
    if (s.gate?.stage) mark(`gate_${s.gate.stage}_seen`);
    const settled = syncDone && s.k?.digest_status !== 'pending' && s.k?.digest_status !== 'building' && s.k?.facts_status !== 'pending' && s.k?.facts_status !== 'building' && !(s.counts.fetching > 0);
    if (settled) break;
    await sleep(POLL_MS);
  }
  if (!syncDone) console.log('SYNC STILL RUNNING at the 20 min limit');
  const fin = await prisma.kundli.findUnique({ where: { id: kundliId }, select: { queue_status: true } });
  if (fin?.queue_status === 'completed') {
    await prisma.auth.update({ where: { id: created.id }, data: { is_active: true } });
    console.log('chart completed: fake user is_active restored to true');
  } else console.log(`chart NOT completed (${fin?.queue_status}): fake user left is_active=false so no deployed sweep completes it`);
  console.log('SEEN (first poll that showed it):', Object.entries(seen).map(([k, v]) => `${k}=t+${secs(t0, v)}`).join('  '));
  await timings(kundliId, t0, natalIds);
  await verify(kundliId);
  void sync;
}

async function timings(kundliId: string, t0: number, natalIds: string[]): Promise<void> {
  const k = await prisma.kundli.findUnique({ where: { id: kundliId }, select: { created_at: true, queue_completed_at: true, digest_built_at: true } });
  const rows = await prisma.kundliData.findMany({ where: { kundli_id: kundliId }, select: { data_type: true, variant: true, status: true, fetched_at: true, fetch_started_at: true } });
  const ready = rows.filter((r) => r.status === 'ready' && r.fetched_at && r.fetched_at.getTime() >= t0).map((r) => r.fetched_at!.getTime());
  const natal = rows.filter((r) => r.variant === '' && natalIds.includes(r.data_type));
  const natalSettled = natal.filter((r) => r.status !== 'fetching').map((r) => (r.fetched_at ?? r.fetch_started_at)?.getTime() ?? 0);
  const facts = await prisma.kundliFacts.findFirst({ where: { kundli_id: kundliId }, orderBy: { built_at: 'desc' }, select: { built_at: true } });
  const pipe = await prisma.kundliPipeline.findUnique({ where: { kundli_id: kundliId }, select: { stage: true, updated_at: true } });
  const base = t0;
  console.log(`TIMINGS from this run's start ${new Date(t0).toISOString()} (kundli created ${k?.created_at.toISOString()}; stored timestamps):`);
  console.log(`  first row stored        ${ready.length ? secs(base, Math.min(...ready)) : '-'}`);
  console.log(`  natal rows settled      ${natal.length >= natalIds.length && natalSettled.length === natal.length ? secs(base, Math.max(...natalSettled)) : `not all (${natalSettled.length}/${natalIds.length})`}`);
  console.log(`  all rows settled        ${rows.length ? secs(base, Math.max(...rows.map((r) => (r.fetched_at ?? r.fetch_started_at)?.getTime() ?? 0))) : '-'}`);
  console.log(`  chat gate (completed)   ${secs(base, k?.queue_completed_at)}`);
  console.log(`  facts built             ${secs(base, facts?.built_at)}`);
  console.log(`  digest built            ${secs(base, k?.digest_built_at)}`);
  console.log(`  pipeline row            ${pipe ? `${pipe.stage} at ${secs(base, pipe.updated_at)}` : 'none'}`);
}

/** Shallow shape of a payload: keys and array lengths, never deep values. */
function shape(v: unknown, depth = 0): string {
  if (Array.isArray(v)) return `[${v.length}]${v.length && depth < 1 ? shape(v[0], depth + 1) : ''}`;
  if (v && typeof v === 'object') {
    const keys = Object.keys(v as object);
    return depth >= 1 ? `{${keys.slice(0, 14).join(',')}${keys.length > 14 ? ',…' : ''}}` : `{${keys.slice(0, 20).map((k) => `${k}:${shape((v as Record<string, unknown>)[k], depth + 1)}`).join(', ')}${keys.length > 20 ? ', …' : ''}}`;
  }
  return typeof v;
}

async function verify(kundliId: string): Promise<void> {
  const now = new Date();
  const plan = await loadRegistrationPlan(chartDataDeps(prisma));
  const served = await prisma.chartDataType.findMany({ where: { served: true, enabled: true }, select: { id: true, change_class: true, variant_kind: true, tier: true } });
  const rows = await prisma.kundliData.findMany({ where: { kundli_id: kundliId }, select: { data_type: true, variant: true, status: true, error: true, valid_to: true, calc_version: true, payload: true } });
  const counts: Record<string, number> = {};
  for (const r of rows) counts[r.status] = (counts[r.status] ?? 0) + 1;
  console.log(`VERIFY ${kundliId.slice(0, 8)} rows=${rows.length} ${JSON.stringify(counts)}`);
  console.log(`  catalogue served=${served.length}; registration set=${plan.requested.length}; served but not per-person (moving/on-demand, not pulled at registration)=${served.filter((t) => !plan.requested.some((p) => p.id === t.id)).map((t) => `${t.id}(${t.change_class}/${t.variant_kind})`).join(', ') || 'none'}`);
  const gaps: string[] = [];
  for (const t of plan.requested) {
    const variant = t.variantKind === 'year' ? 'current' : '';
    const r = rows.find((x) => x.data_type === t.id && x.variant === variant);
    if (!r) gaps.push(`${t.id}[${variant || 'natal'}] MISSING (no row)`);
    else if (r.status !== 'ready') gaps.push(`${t.id}[${variant || 'natal'}] ${r.status}${r.valid_to ? ' given-up' : ''}: ${(r.error ?? '').replace(/\s+/g, ' ').slice(0, 160)}`);
  }
  console.log(`  registration types ready ${plan.requested.length - gaps.length}/${plan.requested.length}`);
  for (const g of gaps) console.log(`  GAP ${g}`);
  for (const r of rows.filter((x) => x.status !== 'ready' && !plan.requested.some((t) => t.id === x.data_type))) console.log(`  other non-ready row ${r.data_type}[${r.variant}] ${r.status}: ${(r.error ?? '').slice(0, 120)}`);

  const get = (id: string, variant = '') => rows.find((r) => r.data_type === id && r.variant === variant && r.status === 'ready')?.payload as unknown;
  const legacy = new Map(plan.requested.filter((t) => t.legacyColumn).map((t) => [t.legacyColumn!, t.id]));
  const bio = get(legacy.get('biodata') ?? 'biodata');
  console.log(`  biodata type=${legacy.get('biodata')} shape=${shape(bio)}`);
  if (bio && typeof bio === 'object') {
    const flat = JSON.stringify(bio);
    console.log(`  biodata mentions 1991=${flat.includes('1991')} 03/15=${/1991-03-15|15[-/ ]0?3[-/ ]1991|1991[,\s]+3[,\s]+15|"month":\s*3/.test(flat)} 07:20=${/07:20|7:20/.test(flat)} Pune=${/pune/i.test(flat)}`);
    console.log(`  biodata excerpt ${flat.slice(0, 600)}`);
  }
  const d1 = get(legacy.get('d1') ?? 'd1');
  console.log(`  d1 type=${legacy.get('d1')} shape=${shape(d1)}`);
  for (const id of ['dasha.vimsottari', 'dasha.applicable']) console.log(`  ${id} present=${get(id) != null} shape=${shape(get(id))}`);
  const sph = rows.filter((r) => /sphuta/i.test(r.data_type));
  for (const r of sph) {
    const flat = JSON.stringify(r.payload ?? null);
    console.log(`  ${r.data_type}[${r.variant}] ${r.status} yogi=${/"yogi/i.test(flat)} sahayogi=${/sahayogi|saha_yogi/i.test(flat)} avayogi=${/avayogi/i.test(flat)} shape=${shape(r.payload)}`);
  }

  const digest = await prisma.kundliDigest.groupBy({ by: ['section'], where: { kundli_id: kundliId }, _count: { _all: true } });
  console.log(`  kundli_digest ${JSON.stringify(Object.fromEntries(digest.map((d) => [d.section, d._count._all])))}`);
  const act = await prisma.kundliActivation.groupBy({ by: ['system', 'level'], where: { kundli_id: kundliId }, _count: { _all: true }, _min: { from_date: true }, _max: { to_date: true } });
  console.log(`  kundli_activation systems=${new Set(act.map((a) => a.system)).size} rows=${act.reduce((n, a) => n + a._count._all, 0)}`);
  for (const a of act.filter((x) => x.system === 'vimsottari').sort((x, y) => x.level - y.level)) console.log(`    vimsottari L${a.level} n=${a._count._all} ${a._min.from_date?.toISOString().slice(0, 10)} .. ${a._max.to_date?.toISOString().slice(0, 10)}`);
  const today = now.toISOString().slice(0, 10);
  const todayD = new Date(`${today}T00:00:00Z`);
  for (const level of [1, 2, 3]) {
    const n = await prisma.kundliActivation.count({ where: { kundli_id: kundliId, system: 'vimsottari', level, from_date: { lte: todayD }, to_date: { gte: todayD } } });
    console.log(`    vimsottari L${level} spans covering today=${n}`);
  }

  const loaded = await loadPipelineInput(prisma, kundliId, now);
  if (loaded) {
    const s = computePipeline(loaded.input, loaded.context);
    console.log(`  MANIFEST stage=${s.stage} verdict=${s.verdict} chat=${s.verdicts.chat} pass1=${s.verdicts.pass1} done=${s.done}/${s.total} counts=${JSON.stringify(s.counts)}`);
    for (const g of s.gaps) console.log(`    gap ${g.required ? 'REQUIRED ' : ''}${g.id} ${g.code}${g.givenUp ? ' (given up)' : ''}${g.detail ? `: ${g.detail}` : ''}`);
  }
  const stored = await readPipelineRow(prisma, kundliId);
  console.log(`  kundli_pipeline row ${stored ? JSON.stringify({ stage: stored.stage, verdict: stored.verdict, done: stored.done, total: stored.total }) : 'none'}`);
  const read = await readGateFacts(prisma, kundliId, now);
  if (read) {
    const v = gateView(read.facts, read.row);
    console.log(`  GATE chart=${read.facts.chartStatus} digest=${read.facts.digestStatus} view=${JSON.stringify(v)}`);
  }
}

async function inspect(prefix: string): Promise<void> {
  const ks = await prisma.kundli.findMany({ where: { id: { startsWith: prefix } }, select: { id: true, user_id: true, created_at: true, queue_status: true, queue_started_at: true, queue_completed_at: true, digest_status: true, digest_built_at: true, digest_error: true, facts_status: true, last_sync_error: true } });
  for (const k of ks) {
    const user = await prisma.auth.findUnique({ where: { id: k.user_id }, select: { is_active: true, kundli_added: true, created_at: true } });
    const latest = await prisma.kundli.findFirst({ where: { user_id: k.user_id }, orderBy: { created_at: 'desc' }, select: { id: true } });
    console.log(`INSPECT ${k.id.slice(0, 8)} user=${k.user_id.slice(0, 8)} active=${user?.is_active} kundli_added=${user?.kundli_added} latest_for_user=${latest?.id === k.id}`);
    console.log(`  created=${k.created_at.toISOString()} queue=${k.queue_status} started=${k.queue_started_at?.toISOString() ?? null} completed=${k.queue_completed_at?.toISOString() ?? null}`);
    console.log(`  facts=${k.facts_status} digest=${k.digest_status} digest_built=${k.digest_built_at?.toISOString() ?? null} digest_error=${k.digest_error?.slice(0, 120) ?? null}`);
    console.log(`  last_sync_error=${k.last_sync_error?.slice(0, 200) ?? null}`);
    const rows = await prisma.kundliData.findMany({ where: { kundli_id: k.id }, select: { data_type: true, variant: true, status: true, error: true, fetch_started_at: true, fetched_at: true, valid_to: true, calc_version: true } });
    const counts: Record<string, number> = {};
    for (const r of rows) counts[r.status] = (counts[r.status] ?? 0) + 1;
    console.log(`  rows=${rows.length} ${JSON.stringify(counts)} newest_fetch=${rows.map((r) => r.fetched_at?.toISOString() ?? '').sort().pop()}`);
    for (const r of rows.filter((x) => x.status !== 'ready')) console.log(`    ${r.data_type}[${r.variant}] ${r.status} cv=${r.calc_version} started=${r.fetch_started_at?.toISOString() ?? null} fetched=${r.fetched_at?.toISOString() ?? null} valid_to=${r.valid_to?.toISOString() ?? null} err=${(r.error ?? '').replace(/\s+/g, ' ').slice(0, 200)}`);
    const plan = await loadRegistrationPlan(chartDataDeps(prisma));
    const missing = plan.requested.filter((t) => !rows.some((r) => r.data_type === t.id && r.variant === (t.variantKind === 'year' ? 'current' : '')));
    console.log(`  registration types with no row: ${missing.map((t) => t.id).join(', ') || 'none'}`);
    await verifyManifestOnly(k.id);
  }
}

async function verifyManifestOnly(kundliId: string): Promise<void> {
  const now = new Date();
  const loaded = await loadPipelineInput(prisma, kundliId, now);
  if (loaded) {
    const s = computePipeline(loaded.input, loaded.context);
    console.log(`  MANIFEST stage=${s.stage} verdict=${s.verdict} chat=${s.verdicts.chat} pass1=${s.verdicts.pass1} done=${s.done}/${s.total}`);
    for (const g of s.gaps) console.log(`    gap ${g.required ? 'REQUIRED ' : ''}${g.id} ${g.code}${g.givenUp ? ' (given up)' : ''}${g.detail ? `: ${g.detail}` : ''}`);
  }
  const stored = await readPipelineRow(prisma, kundliId);
  console.log(`  kundli_pipeline row ${stored ? JSON.stringify({ stage: stored.stage, verdict: stored.verdict, done: stored.done, total: stored.total }) : 'none'}`);
}

const [cmd, arg] = process.argv.slice(2);
try {
  if (cmd === 'run') await run();
  else if (cmd === 'verify' && arg) await verify(arg);
  else if (cmd === 'inspect' && arg) await inspect(arg);
  else console.log('usage: run | verify <kundliId> | inspect <idPrefix>');
} finally {
  await prisma.$disconnect();
}
process.exit(0);
