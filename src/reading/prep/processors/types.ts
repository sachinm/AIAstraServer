/**
 * The contract every preparation processor keeps (docs/techniques/11 rev 4 §4.3 "Every processor has the same four
 * steps"): resolve its requirements (found in the store, run now, or missing) → cut its slices and store them → run its
 * sub-agents (phase 3) → store each answer with its dates. A unit already stored with the same inputs is read, not made
 * again, so a rerun resumes at the first missing unit.
 *
 * In phase 2 no processor makes a model call: the model units are declared and recorded `missing (phase 3)`.
 */
import type { PrismaClient } from '@prisma/client';
import type { ActivationRow } from '../../digest/activation.js';
import type { DigestView } from '../../digest/types.js';
import type { Limiter } from '../../llm/limiter.js';
import type { RolesPackResult } from '../../roles/pack.js';
import type { SelfV2Deps, SelfV2SubResult } from '../../self/sub/index.js';
import type { PrepJobSpec } from '../order.js';
import type { RequirementLog } from '../requirements.js';

/** Suppliers a processor calls; each defaults to the real one (tests and the dry run replace them). */
export interface ProcessorDeps {
  /** the sub-techniques S1–S10 (default `runSelfSubTechniques`, called directly, never through the v2 build) */
  subTechniques?: (deps: SelfV2Deps, args: { userId: string; kundliId: string; asOf: string }) => Promise<SelfV2SubResult | { status: 'preparing' }>;
  /** extra deps handed to the sub-techniques (the dry run passes a stored-only pressure loader) */
  subDeps?: Partial<Omit<SelfV2Deps, 'prisma'>>;
  /** the stored digest (default `loadDigest`) */
  loadDigest?: (prisma: PrismaClient, kundliId: string) => Promise<DigestView | null>;
  /** stored activation rows (default `activationFor`) */
  activationFor?: (prisma: PrismaClient, kundliId: string, q: { from: string; to: string; systems?: string[]; maxLevel?: 1 | 2 | 3 }) => Promise<ActivationRow[]>;
  /** the roles pack (default `buildRolesPack`) */
  rolesPack?: (kundliId: string, asOf: string, deps: { prisma: PrismaClient }) => Promise<RolesPackResult>;
}

export interface ProcessorContext {
  prisma: PrismaClient;
  kundliId: string;
  userId: string;
  /** the day the preparation reads as today (YYYY-MM-DD) */
  asOf: string;
  job: { id: string; dashboard: string; seq: number };
  spec: PrepJobSpec;
  log: RequirementLog;
  /** the chart's model-call limiter (READING_PREP_PARALLEL); unused until phase 3 */
  limiter: Limiter;
  deps: ProcessorDeps;
}

export interface ProcessorResult {
  /** model calls made (0 in phase 2) */
  calls: number;
  costUsd: number;
}

export type Processor = (ctx: ProcessorContext) => Promise<ProcessorResult>;

/** The chart's stored data is not ready for this processor yet: the attempt fails and the job is tried again. */
export class PrepNotReady extends Error {
  constructor(what: string) {
    super(`not ready: ${what}`);
    this.name = 'PrepNotReady';
  }
}

export const NO_CALLS: ProcessorResult = Object.freeze({ calls: 0, costUsd: 0 });
