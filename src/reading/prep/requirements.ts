/**
 * What each preparation technique needs and where it was found (docs/techniques/11 rev 4 §4.5 "Requirements"). Every
 * processor declares the units it reads and the units it makes; before it runs, each is resolved and recorded on the
 * job (`reading_prep_jobs.requirements`) as
 *   - found:   stored with the same inputs (the unit's id, where, when it was made, its dates); never run again
 *   - run_now: made by this job now (preparation only; at card time a requirement is found or the card waits)
 *   - missing: not stored and not made here; `note` says why (a model unit of phase 3, an upstream job not done)
 * The record holds ids, unit names, dates and sizes only: never a value from the chart.
 */
import type { PrismaClient } from '@prisma/client';
import { findPreparedOn, type Prepared, type PreparedRecord, type PreparedScope, type PreparedStoreClient } from './store.js';

/** Unit names on the preparation path (§4.5 "one rule for every key-moving change": new names, never the live ones). */
export const UNITS = {
  /** the sub-techniques S1–S10 (§4.9), the person's profile left out */
  subTechniques: 'reading.sub.techniques',
  /** the natal core: the rasi and varga packs and the promise ledger; no date */
  natalCore: 'reading.natal.core',
  /** the dated frame: clock, periods, windows, ledgers and facts of the running period */
  datedFrame: 'reading.dated.frame',
  /** the roles pack (doc 13) in two parts */
  rolesNatal: 'reading.roles.pack.natal',
  rolesDated: 'reading.roles.pack.dated',
  /** a board's slice of engine rows (You: the 12 area briefs) */
  boardSlice: 'reading.board.slice',
  // model units, phase 3
  family: (name: string) => `reading.family.${name}`,
  periodCell: 'reading.period.cell',
  weave: 'reading.weave',
  roles: 'reading.roles',
  lensThread: 'reading.lens.thread',
} as const;

/** The seven shared readers (§4.4), each a phase 3 model unit. */
export const FAMILY_READERS = ['rasi', 'moon', 'star', 'varga', 'dasha', 'year', 'sky'] as const;

export const PHASE3_NOTE = 'missing (phase 3): model unit, not built yet';

export type RequirementState = 'found' | 'run_now' | 'missing';

export interface Requirement {
  unit: string;
  scope: PreparedScope;
  scopeKey: string;
  state: RequirementState;
  /** the stored answer's id */
  id?: string;
  where?: 'reading_prepared';
  madeAt?: string;
  validFrom?: string;
  validTo?: string;
  /** the stored answer's size (characters of its JSON) and a token estimate (chars / 4) */
  chars?: number;
  estTokens?: number;
  note?: string;
}

export interface RequirementSpec {
  unit: string;
  scope: PreparedScope;
  scopeKey?: string;
  /** a model unit not built in this phase: always recorded missing */
  phase3?: boolean;
  /** the input it would be given, when known (dry run and review) */
  inputChars?: number;
  note?: string;
}

const sizeOf = (v: unknown): { chars: number; estTokens: number } => {
  const chars = JSON.stringify(v ?? null).length;
  return { chars, estTokens: Math.ceil(chars / 4) };
};

/** The requirement list of one job, in the order it was resolved. */
export class RequirementLog {
  private readonly items: Requirement[] = [];

  /** a unit found stored, or made now by this job */
  fromPrepared(p: Prepared, note?: string): Requirement {
    return this.push(recordOf(p.record, p.reused ? 'found' : 'run_now', note));
  }

  /** a unit resolved from the store (found), or not (missing, with why) */
  resolved(spec: RequirementSpec, rec: PreparedRecord | null, missingNote?: string): Requirement {
    if (rec) return this.push(recordOf(rec, 'found', spec.note));
    return this.missing(spec, missingNote);
  }

  missing(spec: RequirementSpec, note?: string): Requirement {
    return this.push({
      unit: spec.unit,
      scope: spec.scope,
      scopeKey: spec.scopeKey ?? '',
      state: 'missing',
      ...(spec.inputChars != null ? { chars: spec.inputChars, estTokens: Math.ceil(spec.inputChars / 4) } : {}),
      note: note ?? (spec.phase3 ? PHASE3_NOTE : spec.note ?? 'missing'),
    });
  }

  list(): Requirement[] {
    return [...this.items];
  }

  counts(): Record<RequirementState, number> {
    const c: Record<RequirementState, number> = { found: 0, run_now: 0, missing: 0 };
    for (const r of this.items) c[r.state] += 1;
    return c;
  }

  private push(r: Requirement): Requirement {
    this.items.push(r);
    return r;
  }
}

function recordOf(rec: PreparedRecord, state: RequirementState, note?: string): Requirement {
  return {
    unit: rec.unit,
    scope: rec.scope,
    scopeKey: rec.scopeKey,
    state,
    id: rec.id,
    where: 'reading_prepared',
    madeAt: rec.createdAt.toISOString(),
    validFrom: rec.validFrom,
    validTo: rec.validTo,
    ...sizeOf(rec.answer),
    ...(note ? { note } : {}),
  };
}

/** Resolve an upstream unit from the store on `on` (YYYY-MM-DD); a phase 3 unit is always missing. */
export async function resolveRequirement(prisma: PrismaClient | PreparedStoreClient, log: RequirementLog, kundliId: string, spec: RequirementSpec, on: string): Promise<Requirement> {
  if (spec.phase3) return log.missing(spec);
  const rec = await findPreparedOn(prisma, { kundliId, unit: spec.unit, scopeKey: spec.scopeKey ?? '', on });
  return log.resolved(spec, rec, `missing: not stored for ${on}`);
}
