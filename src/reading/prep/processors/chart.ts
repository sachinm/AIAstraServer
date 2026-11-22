/**
 * Job 0, the chart (docs/techniques/11 rev 4 §4.3, §4.9). Calls each supplier the v2 build used DIRECTLY, never through
 * `self/v2/build` (rule 13; it runs whatever SELF_V2_BUILD says):
 *   - the sub-techniques S1–S10 (`runSelfSubTechniques`)         → `reading.sub.techniques` (dated)
 *   - the 12 Self area briefs (`buildAreaBriefs`)                 → the You board's slice (`reading.board.slice`, self)
 *   - the family packs (`buildFamilySlices`, code only)           → the natal core (`oraclePrefix` with no frame; no date)
 *                                                                   and the dated frame (`oracleFrame`, the briefs moved
 *                                                                   to the You slice)
 *   - the roles pack (`buildRolesPack`, doc 13)                   → `reading.roles.pack.natal` and `.dated`
 * and declares the model units of phase 3 (the seven family readers, the period cells, the weave, the roles reading) as
 * requirements `missing (phase 3)`, with the size of what each would be given. No model call is made.
 *
 * The person is left out (§4.5, AGENTS.md rule 8): the sub-techniques always load the profile, so `sub.profile` and the
 * profile and confirm stamps are removed before anything is hashed or stored. Every input hash is the hash of the content
 * (never of `asOf`); every dated unit carries the dates of the running period it was cut for.
 *
 * Node computes nothing astrological here; every supplier is the existing one, unchanged (the live prefix stays byte for
 * byte: `natalPrefixPin`).
 */
import { buildFamilySlices } from '../../families/run.js';
import { buildRolesPack, type RolesDashaSystem } from '../../roles/pack.js';
import { buildAreaBriefs } from '../../self/areas/index.js';
import { runSelfSubTechniques } from '../../self/sub/index.js';
import type { SelfBuildContext } from '../../self/v2types.js';
import { buildOracleInput, oracleFrame, oraclePrefix } from '../../slices/natalPrefix.js';
import { FAMILY_READERS, UNITS } from '../requirements.js';
import { contentHash, getOrMakePrepared, NATAL_FROM, NATAL_TO, type PreparedKey } from '../store.js';
import { NO_CALLS, PrepNotReady, type ProcessorContext, type ProcessorResult } from './types.js';

/** The build context with the person taken out: no profile, no profile or confirm stamp. */
export function withoutPerson(ctx: SelfBuildContext): SelfBuildContext {
  const { profile: _profile, ...sub } = ctx.sub;
  return { ...ctx, stamps: { ...ctx.stamps, profileHash: null, confirmHash: null }, sub };
}

/** The dates a dated unit of this build is cut for: the running sub-period, else the running period, else the day. */
export function frameDates(ctx: SelfBuildContext): { from: string; to: string } {
  const p = ctx.sub.periods;
  const span = p?.runningSub ?? p?.running ?? null;
  return span && span.from <= span.to ? { from: span.from, to: span.to } : { from: ctx.asOf, to: ctx.asOf };
}

/**
 * The dates the dated roles pack holds for: inside every running period (and running sub-period) it lists, so a new
 * period anywhere gives a new unit. Selection by stored dates only.
 */
export function rolesDatedDates(systems: readonly RolesDashaSystem[], asOf: string): { from: string; to: string } {
  let from = '';
  let to = '';
  for (const s of systems) {
    const r = s.running;
    if (!r) continue;
    const span = r.runningSub ?? r.period;
    if (!from || span.from > from) from = span.from;
    if (!to || span.to < to) to = span.to;
  }
  return from && to && from <= asOf && asOf <= to ? { from, to } : { from: asOf, to: asOf };
}

const key = (ctx: ProcessorContext, unit: string, dates: { from: string; to: string }, inputHash: string, scope: PreparedKey['scope'] = 'chart', scopeKey = ''): PreparedKey => ({
  kundliId: ctx.kundliId,
  unit,
  scope,
  scopeKey,
  validFrom: dates.from,
  validTo: dates.to,
  inputHash,
});

const NATAL = { from: NATAL_FROM, to: NATAL_TO };

export async function chartProcessor(ctx: ProcessorContext): Promise<ProcessorResult> {
  const { prisma, kundliId, userId, asOf, log, deps } = ctx;
  const sub = await (deps.subTechniques ?? runSelfSubTechniques)({ prisma, ...(deps.loadDigest ? { loadDigest: deps.loadDigest } : {}), ...(deps.subDeps ?? {}) }, { userId, kundliId, asOf });
  if ('status' in sub) throw new PrepNotReady('the digest (sub-techniques)');
  const build = withoutPerson(sub.ctx);
  const dated = frameDates(build);
  const jobId = ctx.job.id;

  // 1. the sub-techniques' outputs, the person left out
  const subAnswer = { stamps: build.stamps, sub: build.sub, gaps: sub.gaps };
  log.fromPrepared(await getOrMakePrepared(prisma, key(ctx, UNITS.subTechniques, dated, contentHash(subAnswer)), () => ({ answer: subAnswer, jobId })));

  // 2. the You board's slice: the 12 area briefs (§4.5 table: moved out of the shared context)
  const briefs = buildAreaBriefs(build);
  const briefsAnswer = { v: 'self.briefs.v1', digestVersion: build.stamps.digestVersion, briefs };
  log.fromPrepared(await getOrMakePrepared(prisma, key(ctx, UNITS.boardSlice, dated, contentHash(briefsAnswer), 'board', 'self'), () => ({ answer: briefsAnswer, board: 'self', jobId })));

  // 3. the natal core (no date) and the dated frame, cut beside the live prefix, which is left as it is
  const family = buildFamilySlices(build, sub.loaded);
  const core = oraclePrefix(family.packs, build.sub.promise);
  log.fromPrepared(
    await getOrMakePrepared(prisma, key(ctx, UNITS.natalCore, NATAL, contentHash(core.text)), () => ({ answer: { text: core.text, keys: core.keys }, keysGiven: core.keys, jobId })),
  );
  let frameChars = 0;
  try {
    const frame = oracleFrame(buildOracleInput(build, [], []));
    frameChars = frame.text.length;
    const frameAnswer = { text: frame.text, keys: frame.keys, stamps: build.stamps };
    log.fromPrepared(await getOrMakePrepared(prisma, key(ctx, UNITS.datedFrame, dated, contentHash(frameAnswer)), () => ({ answer: frameAnswer, keysGiven: frame.keys, jobId })));
  } catch (e) {
    // a sub-technique output the frame needs is missing (recorded in the sub-techniques' gaps): named, never filled in
    log.missing({ unit: UNITS.datedFrame, scope: 'chart' }, `missing: ${(e as Error).message.slice(0, 160)}`);
  }

  // 4. the roles pack (doc 13): natal, once per chart; dated, for the running periods
  const roles = await (deps.rolesPack ?? buildRolesPack)(kundliId, asOf, { prisma });
  log.fromPrepared(await getOrMakePrepared(prisma, key(ctx, UNITS.rolesNatal, NATAL, roles.natalHash), () => ({ answer: roles.pack.natal, jobId })));
  const rolesDated = { dated: roles.pack.dated, missing: roles.pack.missing };
  log.fromPrepared(await getOrMakePrepared(prisma, key(ctx, UNITS.rolesDated, rolesDatedDates(roles.pack.dated.systems, asOf), contentHash(rolesDated)), () => ({ answer: rolesDated, jobId })));

  // 5. the model units of phase 3, declared with what each would be given
  for (const name of FAMILY_READERS) {
    const s = family.slices[`family.${name}` as keyof typeof family.slices];
    log.missing({ unit: UNITS.family(name), scope: 'chart', phase3: true, ...(s ? { inputChars: s.prefix.length + s.suffix.length } : {}) });
  }
  log.missing({ unit: UNITS.periodCell, scope: 'chart', phase3: true, inputChars: core.text.length + frameChars });
  log.missing({ unit: UNITS.weave, scope: 'chart', phase3: true });
  log.missing({ unit: UNITS.roles, scope: 'chart', phase3: true, inputChars: JSON.stringify(roles.pack).length });
  return NO_CALLS;
}
