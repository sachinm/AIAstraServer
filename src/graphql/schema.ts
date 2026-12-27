import { GraphQLError } from 'graphql';
import { createSchema } from 'graphql-yoga';
import { chatCategory } from '../chat/categories.js';
import type { Prisma } from '@prisma/client';
import {
  signup,
  requestMagicLink,
  loginWithMagicLink,
  startSignup,
  verifySignupCode,
} from '../services/authService.js';
import { completeProfile, ownProfileFields, referralStats, updateProfile } from '../services/profileService.js';
import { getClientIp } from '../lib/requestMeta.js';
import { factsFromFetch, recordAccountEvent, subjectTag } from '../audit/accountEvents.js';
import { alertOwnerOfAuth } from '../notify/ownerAlerts.js';
import { checkTerms, currentTermsInfo, recordTermsAcceptance } from '../auth/terms.js';
import { extractAuthToken, forgetUser } from '../auth/requestAuth.js';
import { checkRateLimit } from '../lib/redis/rateLimiter.js';
import { revokeUserSessionInRedis } from '../lib/redis/sessionStore.js';
import { popLastOtpFailure } from '../auth/emailCode.js';
import { assertTurnstileIfConfigured } from '../services/turnstileService.js';
import {
  setSessionCookie,
  setCsrfCookie,
  clearSessionCookie,
  clearCsrfCookie,
} from '../auth/cookies.js';
import { generateCsrfToken } from '../auth/csrf.js';

function popLastTurnstileFailure(clientIp?: string | null) {
  const fn = (
    assertTurnstileIfConfigured as unknown as {
      popLastFailure?: (ip?: string | null) => { reason: string; errorCodes: string[] } | null;
    }
  ).popLastFailure;
  return typeof fn === 'function' ? fn(clientIp) : null;
}
import { runRagQuery, processKundliUpload } from '../services/kundliService.js';
import { chatWithConfiguredProvider } from '../services/chatLlmService.js';
import { validateAskForUser, persistAskTurn } from '../services/askChatTurn.js';
import { questionGate, wasDeclined } from '../billing/questionGate.js';
import { sidebarColumns } from '../services/kundliSidebar.js';
import {
  logChatProviderError,
  publicMessageFromChatProviderError,
} from '../services/publicChatError.js';
import * as adminService from '../services/adminService.js';
import { enqueueKundliSync, kundliStatusFromQueue, ensureUserGateReady } from '../services/kundliQueueService.js';
import { resumeChartBuild, scheduleKundliSync } from '../services/kundliSyncWorker.js';
import { getChartStatus } from '../services/chartStatusService.js';
import { readingGateForUser } from '../reading/prep/gate.js';
import { readChartColumns } from '../reading/chartData/chartsPageReader.js';
import { prismaChartDataRepo } from '../reading/chartData/store.js';
import { writeLegacyColumnsThrough } from '../reading/chartData/writeThrough.js';
import { requireAuth, requireRoles } from './rbac.js';
import { isTimelineEnabled } from '../reading/timeline/config.js';
import { listLedger, resolveKundli } from '../reading/timeline/ledgerStore.js';
import { ALL_AUTHENTICATED_ROLES } from './rbac.js';
import { askingGuide } from '../reading/coach/content.js';
import { isBucketId } from '../reading/buckets/taxonomy.js';
import { canonicalRole, isAdminRole, roleCan } from '../auth/roles.js';
import type { GraphQLContext } from './context.js';
import { deriveChatTitleFromQuestion } from '../lib/chatTitle.js';
import { deleteUserCaches } from '../reading/llm/promptCache.js';

const typeDefs = /* GraphQL */ `
  type User {
    id: ID!
    username: String
    email: String
    role: String
    name: String
    "Own profile only (me). True when the account is locked: every other operation answers ACCOUNT_LOCKED."
    locked: Boolean
    "False until page 2 of registration is saved. The web routes such a user to page 2."
    profile_complete: Boolean!
    email_verified: Boolean!
    "pending | building | ready, from the kundli queue."
    kundli_status: String!
    "Own profile only (me). The build's state and progress."
    chart: ChartStatus
    "Own profile only (me). male | female | prefer_not_to_say"
    gender: String
    "Own profile only (me). YYYY-MM-DD; null when not set"
    date_of_birth: String
    "Own profile only (me). HH:MM 24-hour; null when not set"
    time_of_birth: String
    "Own profile only (me). ISO 3166-1 alpha-2"
    country_code: String
    "Own profile only (me)."
    city: String
    "Own profile only (me). en | hi"
    language: String
    "Own profile only (me). exact | approximate | unknown"
    birth_time_certainty: String!
    "Own profile only (me). Null while limits are off."
    plan: PlanStatus
  }

  "The person's plan and questions. Access reads the paid state; desired_plan is only what they chose."
  type PlanStatus {
    "free | plus | unlimited: what they can use now"
    code: String!
    desired_plan: String!
    desired_interval: String
    is_paid: Boolean!
    interval: String
    used: Int!
    limit: Int
    remaining: Int
    "month | none"
    window: String!
    resets_at: String
    exempt: Boolean!
    "This month's questions by kind. Null for staff, Unlimited, or when it could not be read."
    breakdown: UsageBreakdown
  }

  type UsageBreakdown {
    chat: Int!
    cardchat: Int!
    board_refresh: Int!
    other: Int!
  }

  type ChartStatus {
    "pending | building | chat_ready | ready | failed. Chat is open at chat_ready and ready."
    status: String!
    "gate | facts | rest, or null when nothing is running"
    stage: String
    gate_done: Int!
    gate_total: Int!
    rest_done: Int!
    rest_total: Int!
    "pending | building | ready | failed | unsupported"
    facts_status: String!
    "full | legacy: what chat answers with right now"
    reading_mode: String!
    "A sentence for the user when status is failed"
    last_error: String
    "The chart's one status and the reading gate (docs/techniques/11 rev 4 §4.8); null without a chart"
    pipeline: PipelineView
  }

  "The one status of a chart from registration to ready, and whether a reading may start"
  type PipelineView {
    "registered | pulling | checking | chart_ready | preparing | ready | blocked | paused | inactive"
    stage: String!
    "steps or jobs finished"
    done: Int!
    total: Int!
    "one plain sentence for the person"
    line: String!
    "true: no reading may be started for this chart"
    locked: Boolean!
    "chart | building | preparing, or null when not locked"
    reason: String
  }

  type UserDetails {
    user_id: ID!
    is_active: Boolean
    kundli_added: Boolean
    queue_status: String
  }

  type BiodataResult {
    success: Boolean!
    username: String
    biodata: String
    error: String
  }

  type UserContentResult {
    success: Boolean!
    content: String
    error: String
  }

  type KundliDisplayDataResult {
    success: Boolean!
    error: String
    "True when this account sees the full charts and dashas."
    research: Boolean
    biodata: String
    d1: String
    d2: String
    d4: String
    d7: String
    d9: String
    d10: String
    vimsottari_dasa: String
    narayana_dasa: String
  }

  type LoginResult {
    success: Boolean!
    message: String
    "ACCOUNT_LOCKED when the code was right but the account is locked; terms_required / terms_outdated when the Terms box is required and missing or stale (checked before the code, so the code is not used up)."
    code: String
    token: String
    user: ID
    role: String
    "false when the request was refused before the Turnstile token was checked, so the token is still good and the page keeps it. Null otherwise (the token was spent)."
    turnstileConsumed: Boolean
  }

  type MagicLinkRequestResult {
    success: Boolean!
    message: String
    "false when the request was refused before the Turnstile token was checked, so the token is still good and the page keeps it. Null otherwise (the token was spent)."
    turnstileConsumed: Boolean
  }

  type AskResult {
    success: Boolean!
    answer: String
    error: String
  }

  type SignUpResult {
    success: Boolean!
    message: String
    """Stable machine code for a refused signup, e.g. EMAIL_EXISTS. Null otherwise."""
    code: String
    token: String
    user: ID
    role: String
    "false when the request was refused before the Turnstile token was checked, so the token is still good and the page keeps it. Null otherwise (the token was spent)."
    turnstileConsumed: Boolean
  }

  "The Terms of Use version the sign-in and sign-up checkbox accepts (docs/auth/otp-consent-contract.md)."
  type TermsInfo {
    version: String!
    "loginWithMagicLink refuses without termsAccepted/termsVersion (code terms_required / terms_outdated)."
    requiredOnSignIn: Boolean!
    "startSignup and verifySignupCode refuse without them."
    requiredOnSignUp: Boolean!
  }

  type SignupStartResult {
    success: Boolean!
    "EMAIL_EXISTS when the email already has a verified account; SIGNUP_RETRY on a transient failure; SIGNUP_EMAIL_LIMIT when the day's sign-up emails are used up (try tomorrow); terms_required / terms_outdated when the Terms box is required and missing or stale."
    code: String
    message: String!
    "false when the request was refused before the Turnstile token was checked, so the token is still good and the page keeps it. Null otherwise (the token was spent)."
    turnstileConsumed: Boolean
  }

  type CompleteProfileResult {
    success: Boolean!
    message: String!
    "The user's own referral code."
    referral_code: String
  }

  type UpdateProfileResult {
    success: Boolean!
    message: String!
    "True when a birth field changed and the chart is being rebuilt."
    rebuild: Boolean!
  }

  "Read-only life timeline for the profile page. enabled=false while TIMELINE_ENABLED is off. events and build are JSON strings."
  type TimelineView {
    enabled: Boolean!
    kundli_id: ID
    events: String
    build: String
  }

  type ReferralStat {
    user_id: ID!
    email: String
    name: String
    referral_code: String
    referred_count: Int!
  }

  type ReferralStatsResult {
    success: Boolean!
    error: String
    rows: [ReferralStat!]
  }

  type UploadKundliResult {
    success: Boolean!
    message: String
    kundli_id: ID
  }

  type Chat {
    id: ID!
    user_id: ID!
    name: String
    category: String
    pinned: Boolean
    is_active: Boolean
    created_at: String
  }

  type ChatMessage {
    id: ID!
    chat_id: ID!
    question: String
    ai_answer: String
    created_at: String
  }

  type ChatsResult {
    success: Boolean!
    chats: [Chat!]
    error: String
  }

  type ChatResult {
    success: Boolean!
    chat: Chat
    error: String
  }

  type MessagesResult {
    success: Boolean!
    messages: [ChatMessage!]
    error: String
  }

  type MessageResult {
    success: Boolean!
    message: ChatMessage
    error: String
  }

  type AdminUser {
    id: ID!
    username: String!
    email: String!
    role: String
    is_active: Boolean
    kundli_added: Boolean
    created_at: String
  }

  type AdminUserDetail {
    id: ID!
    username: String!
    email: String!
    role: String
    date_of_birth: String!
    place_of_birth: String
    time_of_birth: String
    gender: String
    is_active: Boolean
    kundli_added: Boolean
    created_at: String
  }

  type UserListResult {
    success: Boolean!
    users: [AdminUser!]
    error: String
  }

  type UserDetailResult {
    success: Boolean!
    user: AdminUserDetail
    error: String
  }

  type UpdateUserResult {
    success: Boolean!
    error: String
  }

  type KundliResult {
    success: Boolean!
    kundli: String
    error: String
    queue_status: String
    queue_started_at: String
    queue_completed_at: String
    last_sync_error: String
  }

  type RefreshKundliResult {
    success: Boolean!
    error: String
  }

  input AdminUpdateUserInput {
    username: String
    email: String
    date_of_birth: String
    place_of_birth: String
    time_of_birth: String
    gender: String
    is_active: Boolean
  }

  "How to ask so astrology can answer (docs/reading-engine/17, 18)."
  type AskingGuideCard {
    bucket: String!
    title: String!
    canAnswer: String!
    goodExample: String!
    weakExample: String!
    rewrite: String!
    include: [String!]!
  }

  type Query {
    "Public: the current Terms of Use version and whether sign-in / sign-up enforce it."
    currentTerms: TermsInfo!
    "Asking guide for one area (bucketId) or for every chip area. Health appears only for roles allowed to discuss it."
    askingGuide(bucketId: String): [AskingGuideCard!]!
    me: User
    meDetails: UserDetails
    myBiodata: BiodataResult
    myContent: UserContentResult
    myKundliDisplayData: KundliDisplayDataResult
    ask(question: String!, chatId: ID): AskResult
    chats: ChatsResult
    activeChat: ChatResult
    chatMessages(chatId: ID!): MessagesResult
    adminListUsers(role: String, search: String): UserListResult
    adminGetUser(id: ID!): UserDetailResult
    adminGetUserChats(userId: ID!): ChatsResult
    adminGetUserKundli(userId: ID!): KundliResult
    "Admin only: referred-user count per referrer, top 50."
    referralStats: ReferralStatsResult!
    "Read-only ledger events and the latest timeline build with its windows, behind TIMELINE_ENABLED."
    myTimeline: TimelineView!
  }

  "Every field optional; only given fields change. A birth field change rebuilds the chart."
  input UpdateProfileInput {
    name: String
    gender: String
    date_of_birth: String
    time_of_birth: String
    country_code: String
    city: String
    "en | hi"
    language: String
    "exact | approximate | unknown"
    birth_time_certainty: String
  }

  input StartSignupInput {
    name: String!
    email: String!
    turnstileToken: String
    "The 18+ and Terms box was ticked."
    termsAccepted: Boolean
    "currentTerms.version as shown to the person."
    termsVersion: String
  }

  input CompleteProfileInput {
    "YYYY-MM-DD, 1900 up to today"
    date_of_birth: String!
    "HH:MM, 24-hour"
    time_of_birth: String!
    "ISO 3166-1 alpha-2"
    country_code: String!
    city: String!
    "male | female | prefer_not_to_say"
    gender: String!
    referral_code: String
    "en | hi"
    language: String
    "exact | approximate | unknown"
    birth_time_certainty: String
  }

  input SignUpInput {
    username: String!
    """Ignored. Accounts get a server-generated password; sign-in is by emailed code."""
    password: String
    email: String!
    date_of_birth: String!
    place_of_birth: String
    time_of_birth: String
    gender: String
    recaptchaToken: String
    turnstileToken: String
  }

  type Mutation {
    "DEPRECATED: use startSignup, verifySignupCode and completeProfile. Kept so old web builds keep working. No longer accepts age."
    signup(input: SignUpInput!): SignUpResult!
    startSignup(input: StartSignupInput!): SignupStartResult!
    verifySignupCode(email: String!, code: String!, termsAccepted: Boolean, termsVersion: String): LoginResult!
    completeProfile(input: CompleteProfileInput!): CompleteProfileResult!
    updateProfile(input: UpdateProfileInput!): UpdateProfileResult!
    "Restart the caller's chart build (the Retry button). A build already running is left alone."
    retryChartBuild: ChartStatus
    requestMagicLink(email: String!, recaptchaToken: String, turnstileToken: String): MagicLinkRequestResult!
    loginWithMagicLink(email: String!, code: String!, recaptchaToken: String, turnstileToken: String, termsAccepted: Boolean, termsVersion: String): LoginResult!
    """Server side of logout: deletes the caller's LLM prompt caches in the background. Always true."""
    logout: Boolean!
    uploadKundli(fileBase64: String!): UploadKundliResult!
    createChat(category: String): ChatResult!
    setChatInactive(chatId: ID!): ChatResult!
    setChatPinned(chatId: ID!, pinned: Boolean!): ChatResult!
    addMessage(chatId: ID!, question: String!, aiAnswer: String!): MessageResult!
    adminUpdateUser(id: ID!, input: AdminUpdateUserInput!): UpdateUserResult!
    adminRefreshUserKundli(userId: ID!): RefreshKundliResult!
  }
`;

function withAuth<T>(
  context: GraphQLContext,
  fn: () => T
): T | { success: false; error: string } {
  try {
    requireRoles(context, [...ALL_AUTHENTICATED_ROLES]);
    return fn();
  } catch (err) {
    const msg = (err as Error)?.message ?? 'Not authenticated';
    return { success: false, error: msg } as T & { success: false; error: string };
  }
}

function withAdmin<T>(
  context: GraphQLContext,
  fn: () => T
): T | { success: false; error: string } {
  try {
    // the role is the auth row's (src/auth/requestAuth.ts); legacy admin/superadmin/support map to aiastra_admin
    requireAuth(context);
    if (!isAdminRole(context.role)) throw new Error('Forbidden');
    return fn();
  } catch (err) {
    const msg = (err as Error)?.message ?? 'Forbidden';
    return { success: false, error: msg } as T & { success: false; error: string };
  }
}

const resolvers = {
  // the gate is read only when the client asks for it (chat turns and page timing read the chart status without it)
  ChartStatus: {
    pipeline(_parent: unknown, _args: unknown, context: GraphQLContext) {
      return context.userId ? readingGateForUser(context.prisma, context.userId) : null;
    },
  },
  Query: {
    currentTerms() {
      return currentTermsInfo();
    },
    askingGuide(_parent: unknown, { bucketId }: { bucketId?: string | null }, context: GraphQLContext) {
      requireRoles(context, [...ALL_AUTHENTICATED_ROLES]);
      const bucket = bucketId && isBucketId(bucketId) ? bucketId : null;
      return askingGuide(bucket, { healthAllowed: roleCan(context.role, 'discuss_health') });
    },
    async me(_parent: unknown, _args: unknown, context: GraphQLContext) {
      try {
        requireRoles(context, [...ALL_AUTHENTICATED_ROLES]);
      } catch {
        return null;
      }
      const { userId, prisma: db } = context;
      if (!userId) return null;
      const user = await db.auth.findUnique({
        where: { id: userId },
        select: {
          id: true,
          username: true,
          email: true,
          role: true,
          name: true,
          profile_complete: true,
          email_verified_at: true,
          gender: true,
          date_of_birth: true,
          time_of_birth: true,
          country_code: true,
          city: true,
          language: true,
          birth_time_certainty: true,
          locked_at: true,
        } as unknown as Prisma.AuthSelect,
      });
      if (!user) return null;
      const locked = context.locked === true || Boolean(user.locked_at);
      const gateState = await ensureUserGateReady(db, userId);
      // a locked account gets no chart builds (docs/admin/01 §4.1.1)
      if (!locked && user.profile_complete !== false && gateState.queue_status !== 'completed') {
        await resumeChartBuild(db, userId);
      }
      const [chart, plan] = await Promise.all([
        getChartStatus(db, userId).catch((err) => {
          console.error('getChartStatus failed:', (err as Error).message);
          return null;
        }),
        questionGate(db).getStatus(userId),
      ]);
      return {
        id: user.id,
        username: user.username,
        email: user.email,
        role: canonicalRole(user.role),
        locked,
        name: user.name ?? null,
        profile_complete: user.profile_complete !== false,
        email_verified: Boolean(user.email_verified_at),
        kundli_status: kundliStatusFromQueue(
          user.profile_complete !== false && !gateState.queue_status ? 'in_progress' : gateState.queue_status
        ),
        chart,
        ...ownProfileFields(user as unknown as Parameters<typeof ownProfileFields>[0]),
        language: (user as { language?: string | null }).language ?? 'en',
        plan,
      };
    },
    async ask(
      _parent: unknown,
      { question, chatId }: { question: string; chatId?: string | null },
      context: GraphQLContext
    ) {
      const result = withAuth(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { success: false, answer: null, error: result.error };
      }
      const { userId, prisma: db } = context;
      if (!userId) {
        return { success: false, answer: null, error: 'Not authenticated' };
      }
      try {
        const pre = await validateAskForUser(db, userId);
        if (!pre.ok) {
          return { success: false, answer: null, error: pre.error };
        }
        const gate = questionGate(db);
        const held = await gate.reserve(userId);
        if (!held.ok) return { success: false, answer: null, error: 'Question limit reached' };
        try {
          const chatResult = await chatWithConfiguredProvider(db, userId, question);
          const { chatId: savedChatId, messageId } = await persistAskTurn(db, userId, chatId, question, chatResult, false);
          if (wasDeclined(chatResult)) await gate.release(held.ticket);
          else await gate.commit(held.ticket, { chatId: savedChatId, messageId });
          return { success: true, answer: chatResult.answerText, error: null };
        } catch (err) {
          await gate.release(held.ticket);
          throw err;
        }
      } catch (err) {
        logChatProviderError('graphql ask', err);
        return {
          success: false,
          answer: null,
          error: publicMessageFromChatProviderError(err),
        };
      }
    },
    async meDetails(_parent: unknown, _args: unknown, context: GraphQLContext) {
      try {
        requireRoles(context, [...ALL_AUTHENTICATED_ROLES]);
      } catch {
        return null;
      }
      const { userId, prisma: db } = context;
      if (!userId) return null;
      const user = await db.auth.findUnique({
        where: { id: userId },
        select: { id: true, is_active: true, kundli_added: true },
      });
      if (!user) return null;
      const gateState = await ensureUserGateReady(db, userId);
      if (gateState.queue_status !== 'completed') await resumeChartBuild(db, userId);
      return {
        user_id: user.id,
        is_active: user.is_active ?? false,
        kundli_added: gateState.kundli_added,
        queue_status: gateState.queue_status,
      };
    },
    async myBiodata(_parent: unknown, _args: unknown, context: GraphQLContext) {
      const result = withAuth(context, () => null);
      if (result && 'success' in result && !result.success) {
        return {
          success: false,
          username: null,
          biodata: null,
          error: result.error,
        };
      }
      const { userId, prisma: db } = context;
      if (!userId) {
        return {
          success: false,
          username: null,
          biodata: null,
          error: 'Not authenticated',
        };
      }
      try {
        const user = await db.auth.findUnique({
          where: { id: userId },
          select: { id: true, is_active: true, kundli_added: true, username: true },
        });
        if (!user || !user.is_active || !user.kundli_added) {
          return {
            success: false,
            username: null,
            biodata: null,
            error: 'Not available',
          };
        }
        const kundli = await db.kundli.findFirst({
          where: { user_id: userId },
          orderBy: { created_at: 'desc' },
          select: { id: true, biodata: true },
        });
        if (!kundli) {
          return {
            success: false,
            username: null,
            biodata: null,
            error: 'No biodata found',
          };
        }
        const { biodata: biodataValue } = await readChartColumns(prismaChartDataRepo(db), kundli.id, ['biodata'], { biodata: kundli.biodata });
        const biodataStr =
          typeof biodataValue === 'string'
            ? biodataValue
            : JSON.stringify(biodataValue ?? {});
        return {
          success: true,
          username: user.username,
          biodata: biodataStr,
          error: null,
        };
      } catch (err) {
        return {
          success: false,
          username: null,
          biodata: null,
          error: (err as Error)?.message || 'Server error',
        };
      }
    },
    async myContent(_parent: unknown, _args: unknown, context: GraphQLContext) {
      const result = withAuth(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { success: false, content: null, error: result.error };
      }
      const { userId, prisma: db } = context;
      if (!userId) {
        return { success: false, content: null, error: 'Not authenticated' };
      }
      try {
        const row = await db.userGeneratedContent.findFirst({
          where: { user_id: userId },
          orderBy: { created_at: 'desc' },
        });
        if (!row) {
          return { success: false, content: null, error: 'No content found' };
        }
        const content = JSON.stringify({
          remedies: row.remedies,
          mantras: row.mantras,
          routines: row.routines,
          created_at: row.created_at,
          kundli_id: row.kundli_id,
        });
        return { success: true, content, error: null };
      } catch (err) {
        return {
          success: false,
          content: null,
          error: (err as Error)?.message || 'Server error',
        };
      }
    },
    async myKundliDisplayData(_parent: unknown, _args: unknown, context: GraphQLContext) {
      const empty = {
        success: false as const,
        error: null as string | null,
        biodata: null as string | null,
        d1: null as string | null,
        d2: null as string | null,
        d4: null as string | null,
        d7: null as string | null,
        d9: null as string | null,
        d10: null as string | null,
        vimsottari_dasa: null as string | null,
        narayana_dasa: null as string | null,
      };
      const result = withAuth(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { ...empty, error: result.error };
      }
      const { userId, prisma: db } = context;
      if (!userId) {
        return { ...empty, error: 'Not authenticated' };
      }
      const jsonToString = (value: Prisma.JsonValue | null | undefined): string | null => {
        if (value === null || value === undefined) return null;
        if (typeof value === 'string') return value;
        return JSON.stringify(value);
      };
      try {
        const user = await db.auth.findUnique({
          where: { id: userId },
          select: { id: true, is_active: true, kundli_added: true, research: true },
        });
        if (!user || !user.is_active) {
          return { ...empty, error: 'Not available' };
        }
        if (!user.kundli_added) {
          return { ...empty, error: 'Kundli sync not complete' };
        }
        const kundli = await db.kundli.findFirst({
          where: { user_id: userId },
          orderBy: { created_at: 'desc' },
          select: {
            id: true,
            biodata: true,
            d1: true,
            d2: true,
            d4: true,
            d7: true,
            d9: true,
            d10: true,
            vimsottari_dasa: true,
            narayana_dasa: true,
          },
        });
        if (!kundli) {
          return { ...empty, error: 'No kundli found' };
        }
        const data = await readChartColumns(
          prismaChartDataRepo(db),
          kundli.id,
          ['biodata', 'd1', 'd2', 'd4', 'd7', 'd9', 'd10', 'vimsottari_dasa', 'narayana_dasa'],
          kundli
        );
        const shown = sidebarColumns(user.research === true, data);
        return {
          success: true,
          error: null,
          research: user.research === true,
          biodata: jsonToString(shown.biodata as Prisma.JsonValue),
          d1: jsonToString(shown.d1 as Prisma.JsonValue),
          d2: jsonToString(shown.d2 as Prisma.JsonValue),
          d4: jsonToString(shown.d4 as Prisma.JsonValue),
          d7: jsonToString(shown.d7 as Prisma.JsonValue),
          d9: jsonToString(shown.d9 as Prisma.JsonValue),
          d10: jsonToString(shown.d10 as Prisma.JsonValue),
          vimsottari_dasa: jsonToString(shown.vimsottari_dasa as Prisma.JsonValue),
          narayana_dasa: jsonToString(shown.narayana_dasa as Prisma.JsonValue),
        };
      } catch (err) {
        return {
          ...empty,
          error: (err as Error)?.message || 'Server error',
        };
      }
    },
    async chats(_parent: unknown, _args: unknown, context: GraphQLContext) {
      const result = withAuth(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { success: false, chats: [], error: result.error };
      }
      const { userId, prisma: db } = context;
      if (!userId) return { success: false, chats: [], error: 'Not authenticated' };
      try {
        const list = await db.chat.findMany({
          where: { user_id: userId },
          orderBy: { created_at: 'desc' },
        });
        const chats = list.map((c) => ({
          id: c.id,
          user_id: c.user_id,
          name: c.name,
          category: c.category,
          pinned: c.pinned_at != null,
          is_active: c.is_active,
          created_at: c.created_at?.toISOString?.() ?? null,
        }));
        return { success: true, chats, error: null };
      } catch (err) {
        return {
          success: false,
          chats: [],
          error: (err as Error)?.message || 'Server error',
        };
      }
    },
    async activeChat(_parent: unknown, _args: unknown, context: GraphQLContext) {
      const result = withAuth(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { success: false, chat: null, error: result.error };
      }
      const { userId, prisma: db } = context;
      if (!userId)
        return { success: false, chat: null, error: 'Not authenticated' };
      try {
        const chat = await db.chat.findFirst({
          where: { user_id: userId, is_active: true },
          orderBy: { created_at: 'desc' },
        });
        if (!chat) return { success: true, chat: null, error: null };
        return {
          success: true,
          chat: {
            id: chat.id,
            user_id: chat.user_id,
            name: chat.name,
            is_active: chat.is_active,
            created_at: chat.created_at?.toISOString?.() ?? null,
          },
          error: null,
        };
      } catch (err) {
        return {
          success: false,
          chat: null,
          error: (err as Error)?.message || 'Server error',
        };
      }
    },
    async chatMessages(
      _parent: unknown,
      { chatId }: { chatId: string },
      context: GraphQLContext
    ) {
      const result = withAuth(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { success: false, messages: [], error: result.error };
      }
      const { userId, prisma: db } = context;
      if (!userId)
        return { success: false, messages: [], error: 'Not authenticated' };
      try {
        const chat = await db.chat.findFirst({
          where: { id: chatId, user_id: userId },
        });
        if (!chat) return { success: false, messages: [], error: 'Not found' };
        const list = await db.message.findMany({
          where: { chat_id: chatId },
          orderBy: { created_at: 'asc' },
        });
        const messages = list.map((m) => ({
          id: m.id,
          chat_id: m.chat_id,
          question: m.question,
          ai_answer: m.ai_answer,
          created_at: m.created_at?.toISOString?.() ?? null,
        }));
        return { success: true, messages, error: null };
      } catch (err) {
        return {
          success: false,
          messages: [],
          error: (err as Error)?.message || 'Server error',
        };
      }
    },
    async adminListUsers(
      _parent: unknown,
      { role, search }: { role?: string | null; search?: string | null },
      context: GraphQLContext
    ) {
      const result = withAdmin(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { success: false, users: [], error: result.error };
      }
      const { prisma: db } = context;
      try {
        const users = await adminService.listUsers(db, role ?? null, search ?? null);
        return {
          success: true,
          users: users.map((u) => ({
            id: u.id,
            username: u.username,
            email: u.email,
            role: u.role,
            is_active: u.is_active,
            kundli_added: u.kundli_added,
            created_at: u.created_at?.toISOString?.() ?? null,
          })),
          error: null,
        };
      } catch (err) {
        return {
          success: false,
          users: [],
          error: (err as Error)?.message || 'Server error',
        };
      }
    },
    async adminGetUser(
      _parent: unknown,
      { id }: { id: string },
      context: GraphQLContext
    ) {
      const result = withAdmin(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { success: false, user: null, error: result.error };
      }
      const { prisma: db } = context;
      try {
        const user = await adminService.getUserById(db, id);
        if (!user) {
          return { success: false, user: null, error: 'User not found' };
        }
        return {
          success: true,
          user: {
            id: user.id,
            username: user.username,
            email: user.email,
            role: user.role,
            date_of_birth: user.date_of_birth,
            place_of_birth: user.place_of_birth,
            time_of_birth: user.time_of_birth,
            gender: user.gender,
            is_active: user.is_active,
            kundli_added: user.kundli_added,
            created_at: user.created_at?.toISOString?.() ?? null,
          },
          error: null,
        };
      } catch (err) {
        return {
          success: false,
          user: null,
          error: (err as Error)?.message || 'Server error',
        };
      }
    },
    async adminGetUserChats(
      _parent: unknown,
      { userId }: { userId: string },
      context: GraphQLContext
    ) {
      const result = withAdmin(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { success: false, chats: [], error: result.error };
      }
      const { prisma: db } = context;
      try {
        const target = await adminService.getUserById(db, userId);
        if (!target) {
          return { success: false, chats: [], error: 'User not found' };
        }
        const list = await db.chat.findMany({
          where: { user_id: userId },
          orderBy: { created_at: 'desc' },
        });
        const chats = list.map((c) => ({
          id: c.id,
          user_id: c.user_id,
          name: c.name,
          is_active: c.is_active,
          created_at: c.created_at?.toISOString?.() ?? null,
        }));
        return { success: true, chats, error: null };
      } catch (err) {
        return {
          success: false,
          chats: [],
          error: (err as Error)?.message || 'Server error',
        };
      }
    },
    async myTimeline(_parent: unknown, _args: unknown, context: GraphQLContext) {
      const off = { enabled: false, kundli_id: null, events: null, build: null };
      try {
        requireRoles(context, [...ALL_AUTHENTICATED_ROLES]);
      } catch {
        return off;
      }
      if (!context.userId || !isTimelineEnabled()) return off;
      const { userId, prisma: db } = context;
      const kundliId = await resolveKundli(db, userId, null);
      if (!kundliId) return { ...off, enabled: true };
      const ledger = await listLedger(db, userId, kundliId);
      const build = await db.timelineBuild.findFirst({
        where: { kundli_id: kundliId, status: 'ready' },
        orderBy: { created_at: 'desc' },
      });
      const windows = build
        ? await db.timelineWindow.findMany({ where: { build_id: build.id }, orderBy: { from: 'asc' } })
        : [];
      return {
        enabled: true,
        kundli_id: kundliId,
        events: JSON.stringify(ledger.status === 'ok' ? ledger.value : []),
        build: build ? JSON.stringify({ ...build, windows }) : null,
      };
    },
    async referralStats(_parent: unknown, _args: unknown, context: GraphQLContext) {
      const denied = withAdmin(context, () => null);
      if (denied && 'success' in denied && !denied.success) {
        return { success: false, error: denied.error, rows: null };
      }
      try {
        const rows = await referralStats(context.prisma);
        return { success: true, error: null, rows };
      } catch (err) {
        return { success: false, error: (err as Error)?.message || 'Server error', rows: null };
      }
    },
    async adminGetUserKundli(
      _parent: unknown,
      { userId }: { userId: string },
      context: GraphQLContext
    ) {
      const result = withAdmin(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { success: false, kundli: null, error: result.error };
      }
      const { prisma: db } = context;
      try {
        const target = await adminService.getUserById(db, userId);
        if (!target) {
          return { success: false, kundli: null, error: 'User not found' };
        }
        const row = await db.kundli.findFirst({
          where: { user_id: userId },
          orderBy: { created_at: 'desc' },
        });
        if (!row) {
          return {
            success: true,
            kundli: null,
            error: null,
            queue_status: null,
            queue_started_at: null,
            queue_completed_at: null,
            last_sync_error: null,
          };
        }
        const data = await readChartColumns(
          prismaChartDataRepo(db),
          row.id,
          ['biodata', 'd1', 'd2', 'd4', 'd7', 'd9', 'd10', 'charakaraka', 'vimsottari_dasa', 'narayana_dasa'],
          row as unknown as Record<string, unknown>
        );
        const kundliJson = {
          id: row.id,
          user_id: row.user_id,
          biodata: data.biodata,
          d1: data.d1,
          d2: data.d2,
          d4: data.d4,
          d7: data.d7,
          d9: data.d9,
          d10: data.d10,
          charakaraka: data.charakaraka,
          vimsottari_dasa: data.vimsottari_dasa,
          narayana_dasa: data.narayana_dasa,
          created_at: row.created_at?.toISOString?.() ?? null,
          queue_status: row.queue_status,
          queue_started_at: row.queue_started_at?.toISOString?.() ?? null,
          queue_completed_at: row.queue_completed_at?.toISOString?.() ?? null,
          last_sync_error: row.last_sync_error,
        };
        return {
          success: true,
          kundli: JSON.stringify(kundliJson, null, 2),
          error: null,
          queue_status: row.queue_status,
          queue_started_at: row.queue_started_at?.toISOString?.() ?? null,
          queue_completed_at: row.queue_completed_at?.toISOString?.() ?? null,
          last_sync_error: row.last_sync_error,
        };
      } catch (err) {
        return {
          success: false,
          kundli: null,
          error: (err as Error)?.message || 'Server error',
          queue_status: null,
          queue_started_at: null,
          queue_completed_at: null,
          last_sync_error: null,
        };
      }
    },
  },
  Mutation: {
    async signup(
      _parent: unknown,
      { input }: { input: Record<string, unknown> },
      context: GraphQLContext
    ) {
      const turnstileToken =
        typeof input.turnstileToken === 'string' ? input.turnstileToken : null;
      const { recaptchaToken: _r, turnstileToken: _t, ...rest } = input;
      const clientIp = getClientIp(context.request);
      const res = await signup(rest, turnstileToken, clientIp);
      const reqFacts = factsFromFetch(context.request);
      const tf = !res.success ? popLastTurnstileFailure(clientIp) : null;
      if (tf) {
        void recordAccountEvent(context.prisma, {
          userId: null,
          action: 'turnstile_failed',
          outcome: 'refused',
          note: tf.reason,
          after: { error_codes: tf.errorCodes, flow: 'signup' },
          request: reqFacts,
        });
      }
      const emailStr = typeof rest.email === 'string' ? rest.email : '';
      void recordAccountEvent(context.prisma, {
        userId: null,
        action: 'sign_up',
        outcome: res.success ? 'ok' : 'code' in res && res.code === 'EMAIL_EXISTS' ? 'refused' : 'failed',
        note: emailStr ? subjectTag(emailStr) : null,
        request: reqFacts,
      });
      return res;
    },
    async startSignup(
      _parent: unknown,
      {
        input,
      }: {
        input: {
          name: string;
          email: string;
          turnstileToken?: string | null;
          termsAccepted?: boolean | null;
          termsVersion?: string | null;
        };
      },
      context: GraphQLContext
    ) {
      const { turnstileToken, termsAccepted, termsVersion, ...rest } = input;
      const reqFacts = factsFromFetch(context.request);
      const terms = checkTerms('sign_up', { termsAccepted, termsVersion });
      if (!terms.ok) {
        void recordAccountEvent(context.prisma, {
          userId: null,
          action: 'sign_up_started',
          outcome: 'refused',
          note: terms.code,
          request: reqFacts,
        });
        // refused before Turnstile is checked, so the token is not spent
        return { success: false, code: terms.code, message: terms.message, turnstileConsumed: false };
      }
      const clientIp = getClientIp(context.request);
      const res = await startSignup(rest, turnstileToken ?? null, clientIp);
      if (res.success && terms.version) {
        // the pending account row exists now (created or reused): store the box ticked on page 1
        const accepted = terms.version;
        void (async () => {
          const row = await context.prisma?.auth
            ?.findFirst?.({ where: { email: { equals: rest.email.trim(), mode: 'insensitive' } }, select: { id: true } })
            .catch(() => null);
          if (row?.id) await recordTermsAcceptance(context.prisma, row.id, accepted, 'sign_up', reqFacts);
        })().catch(() => undefined);
      }
      const tf = !res.success ? popLastTurnstileFailure(clientIp) : null;
      if (tf) {
        void recordAccountEvent(context.prisma, {
          userId: null,
          action: 'turnstile_failed',
          outcome: 'refused',
          note: tf.reason,
          after: { error_codes: tf.errorCodes, flow: 'startSignup' },
          request: reqFacts,
        });
      }
      void recordAccountEvent(context.prisma, {
        userId: null,
        action: 'sign_up_started',
        outcome: res.success ? 'ok' : 'code' in res && res.code === 'EMAIL_EXISTS' ? 'refused' : 'failed',
        note: rest.email ? subjectTag(rest.email) : null,
        request: reqFacts,
      });
      return res;
    },
    async verifySignupCode(
      _parent: unknown,
      {
        email,
        code,
        termsAccepted,
        termsVersion,
      }: { email: string; code: string; termsAccepted?: boolean | null; termsVersion?: string | null },
      context: GraphQLContext
    ) {
      const reqFacts = factsFromFetch(context?.request);
      // checked before the code, so a refusal does not use the code up
      const terms = checkTerms('sign_up', { termsAccepted, termsVersion });
      if (!terms.ok) {
        void recordAccountEvent(context?.prisma, {
          userId: null,
          action: 'sign_up_verify',
          outcome: 'refused',
          note: terms.code,
          request: reqFacts,
        });
        return { success: false, code: terms.code, message: terms.message };
      }
      const res = await verifySignupCode(email, code);
      const locked = !res.success && 'code' in res && res.code === 'ACCOUNT_LOCKED';
      const otpFailure = !res.success && !locked ? popLastOtpFailure(email) : null;
      void recordAccountEvent(context?.prisma, {
        userId: res.success ? res.user : null,
        action: 'sign_up_verify',
        outcome: res.success ? 'ok' : locked ? 'refused' : 'failed',
        note: res.success ? null : subjectTag(email),
        ...(otpFailure ? { after: { otp_reason: otpFailure } } : {}),
        request: reqFacts,
      });
      if (res.success) {
        if ('token' in res && typeof res.token === 'string') {
          const host = context.req?.headers.host || (context.request?.headers?.get?.('host') ?? undefined);
          const origin = (context.req?.headers.origin as string) || (context.request?.headers?.get?.('origin') ?? undefined);
          const hostOrOrigin = origin || host;
          if (context.res) {
            setSessionCookie(context.res, res.token, hostOrOrigin);
            const csrf = generateCsrfToken();
            setCsrfCookie(context.res, csrf, hostOrOrigin);
          } else if (context.cookiesToSet) {
            context.cookiesToSet.push(setSessionCookie({}, res.token, hostOrOrigin));
            const csrf = generateCsrfToken();
            context.cookiesToSet.push(setCsrfCookie({}, csrf, hostOrOrigin));
          }
        }
        if (terms.version) void recordTermsAcceptance(context?.prisma, res.user, terms.version, 'sign_up', reqFacts);
        // the completed sign-up (code verified), not sign_up_started
        alertOwnerOfAuth(context?.prisma, 'sign_up', res.user, email, reqFacts);
      }
      return res;
    },
    async completeProfile(
      _parent: unknown,
      { input }: { input: Record<string, unknown> },
      context: GraphQLContext
    ) {
      try {
        requireRoles(context, [...ALL_AUTHENTICATED_ROLES]);
      } catch {
        return { success: false, message: 'Not authenticated', referral_code: null };
      }
      if (!context.userId) return { success: false, message: 'Not authenticated', referral_code: null };
      return completeProfile(context.prisma, context.userId, input);
    },
    async retryChartBuild(_parent: unknown, _args: unknown, context: GraphQLContext) {
      try {
        requireRoles(context, [...ALL_AUTHENTICATED_ROLES]);
      } catch {
        return null;
      }
      if (!context.userId) return null;
      const rl = await checkRateLimit('chart_calc', context.userId, { prisma: context.prisma });
      if (!rl.allowed) {
        throw new GraphQLError('Too many chart recalculations. Please wait before retrying.', {
          extensions: { code: 'RATE_LIMITED', retryAfterSec: rl.retryAfterSec },
        });
      }
      await resumeChartBuild(context.prisma, context.userId, { force: true });
      return getChartStatus(context.prisma, context.userId);
    },
    async updateProfile(
      _parent: unknown,
      { input }: { input: Record<string, string | null | undefined> },
      context: GraphQLContext
    ) {
      try {
        requireRoles(context, [...ALL_AUTHENTICATED_ROLES]);
      } catch {
        return { success: false, message: 'Not authenticated', rebuild: false };
      }
      if (!context.userId) return { success: false, message: 'Not authenticated', rebuild: false };
      const result = await updateProfile(context.prisma, context.userId, input);
      // names of the fields sent, never their values (birth details, name)
      const sent = Object.entries(input).filter(([, v]) => v !== undefined).map(([k]) => k);
      const refused = !result.success && /cannot be changed/i.test(result.message ?? '');
      void recordAccountEvent(context.prisma, {
        userId: context.userId,
        action: 'profile_update',
        outcome: result.success ? 'ok' : refused ? 'refused' : 'failed',
        fields: sent,
        note: refused ? 'birth_details_locked' : null,
        request: factsFromFetch(context.request),
      });
      return result;
    },
    async requestMagicLink(
      _parent: unknown,
      {
        email,
        turnstileToken,
      }: {
        email: string;
        recaptchaToken?: string | null;
        turnstileToken?: string | null;
      },
      context: GraphQLContext
    ) {
      const clientIp = getClientIp(context.request);
      const sent = await requestMagicLink(email, turnstileToken ?? null, clientIp);
      const reqFacts = factsFromFetch(context.request);
      const tf = !sent.success ? popLastTurnstileFailure(clientIp) : null;
      if (tf) {
        void recordAccountEvent(context.prisma, {
          userId: null,
          action: 'turnstile_failed',
          outcome: 'refused',
          note: tf.reason,
          after: { error_codes: tf.errorCodes, flow: 'requestMagicLink' },
          request: reqFacts,
        });
      }
      void recordAccountEvent(context.prisma, {
        userId: null,
        action: 'sign_in_code_requested',
        outcome: sent.success ? 'ok' : 'failed',
        note: subjectTag(email),
        request: reqFacts,
      });
      return sent;
    },
    async loginWithMagicLink(
      _parent: unknown,
      {
        email,
        code,
        turnstileToken,
        termsAccepted,
        termsVersion,
      }: {
        email: string;
        code: string;
        recaptchaToken?: string | null;
        turnstileToken?: string | null;
        termsAccepted?: boolean | null;
        termsVersion?: string | null;
      },
      context: GraphQLContext
    ) {
      const reqFacts = factsFromFetch(context.request);
      // checked before Turnstile and the code, so a refusal uses up neither
      const terms = checkTerms('sign_in', { termsAccepted, termsVersion });
      if (!terms.ok) {
        void recordAccountEvent(context.prisma, {
          userId: null,
          action: 'sign_in',
          outcome: 'refused',
          note: terms.code,
          request: reqFacts,
        });
        // refused before Turnstile is checked, so the token is not spent
        return { success: false, code: terms.code, message: terms.message, turnstileConsumed: false };
      }
      const clientIp = getClientIp(context.request);
      const login = await loginWithMagicLink(email, code, turnstileToken ?? null, clientIp);
      const tf = !login.success ? popLastTurnstileFailure(clientIp) : null;
      if (tf) {
        void recordAccountEvent(context.prisma, {
          userId: null,
          action: 'turnstile_failed',
          outcome: 'refused',
          note: tf.reason,
          after: { error_codes: tf.errorCodes, flow: 'loginWithMagicLink' },
          request: reqFacts,
        });
      }
      const locked = !login.success && 'code' in login && login.code === 'ACCOUNT_LOCKED';
      const otpFailure = !login.success && !locked && !tf ? popLastOtpFailure(email) : null;
      void recordAccountEvent(context.prisma, {
        userId: login.success ? login.user : null,
        action: 'sign_in',
        outcome: login.success ? 'ok' : locked ? 'refused' : 'failed',
        note: login.success ? null : subjectTag(email),
        ...(otpFailure ? { after: { otp_reason: otpFailure } } : {}),
        request: reqFacts,
      });
      if (login.success) {
        if ('token' in login && typeof login.token === 'string') {
          const host = context.req?.headers.host || (context.request?.headers?.get?.('host') ?? undefined);
          const origin = (context.req?.headers.origin as string) || (context.request?.headers?.get?.('origin') ?? undefined);
          const hostOrOrigin = origin || host;
          if (context.res) {
            setSessionCookie(context.res, login.token, hostOrOrigin);
            const csrf = generateCsrfToken();
            setCsrfCookie(context.res, csrf, hostOrOrigin);
          } else if (context.cookiesToSet) {
            context.cookiesToSet.push(setSessionCookie({}, login.token, hostOrOrigin));
            const csrf = generateCsrfToken();
            context.cookiesToSet.push(setCsrfCookie({}, csrf, hostOrOrigin));
          }
        }
        if (terms.version) void recordTermsAcceptance(context.prisma, login.user, terms.version, 'sign_in', reqFacts);
        alertOwnerOfAuth(context.prisma, 'sign_in', login.user, email, reqFacts);
      }
      return login;
    },
    async logout(_parent: unknown, _args: unknown, context: GraphQLContext) {
      const host = context.req?.headers.host || (context.request?.headers?.get?.('host') ?? undefined);
      const origin = (context.req?.headers.origin as string) || (context.request?.headers?.get?.('origin') ?? undefined);
      const hostOrOrigin = origin || host;
      if (context.res) {
        clearSessionCookie(context.res, hostOrOrigin);
        clearCsrfCookie(context.res, hostOrOrigin);
      } else if (context.cookiesToSet) {
        context.cookiesToSet.push(clearSessionCookie({}, hostOrOrigin));
        context.cookiesToSet.push(clearCsrfCookie({}, hostOrOrigin));
      }
      if (context.userId) {
        const cur = await context.prisma?.auth
          ?.findUnique?.({ where: { id: context.userId }, select: { token_version: true } })
          .catch(() => null);
        const nextTvNum = typeof cur?.token_version === 'number' ? cur.token_version + 1 : null;
        const nextTv = nextTvNum !== null ? nextTvNum : { increment: 1 };
        await context.prisma?.auth
          ?.update?.({
            where: { id: context.userId },
            data: { token_version: nextTv as number },
          })
          .catch(() => undefined);
        forgetUser(context.userId);
        const rawToken = extractAuthToken(context.req?.headers ?? context.request.headers);
        await revokeUserSessionInRedis({
          userId: context.userId,
          rawToken,
          minTokenVersion: nextTvNum,
        }).catch(() => undefined);
        // fire-and-forget: the response never waits for Gemini; the 45-minute sweeper catches anything left
        void deleteUserCaches(context.userId).catch(() => undefined);
        void recordAccountEvent(context.prisma, {
          userId: context.userId,
          action: 'sign_out',
          outcome: 'ok',
          request: factsFromFetch(context.request),
        });
      }
      return true;
    },
    async uploadKundli(
      _parent: unknown,
      { fileBase64 }: { fileBase64: string },
      context: GraphQLContext
    ) {
      const result = withAuth(context, () => null);
      if (result && 'success' in result && !result.success) {
        return {
          success: false,
          message: result.error,
          kundli_id: null,
        };
      }
      const { userId, prisma: db } = context;
      if (!userId) {
        return { success: false, message: 'Not authenticated', kundli_id: null };
      }
      try {
        const buf = Buffer.from(fileBase64, 'base64');
        const kundliJson = JSON.parse(buf.toString()) as Record<string, unknown>;
        const biodata = kundliJson.biodata ?? null;
        const d1 = kundliJson.D1 ?? null;
        const d2 = kundliJson.d2 ?? kundliJson.D2 ?? null;
        const d4 = kundliJson.d4 ?? kundliJson.D4 ?? null;
        const d9 = kundliJson.D9 ?? null;
        const d10 = kundliJson.D10 ?? null;
        const charakaraka = kundliJson.charaKaraka ?? null;
        const vimsottari_dasa = kundliJson.vimsottariDasa ?? null;
        const narayana_dasa = kundliJson.narayanaDasa ?? null;
        const d7 = kundliJson.d7 ?? kundliJson.D7 ?? null;
        const kundli = await db.kundli.create({
          data: {
            user_id: userId,
            biodata: biodata ?? undefined,
            d1: d1 ?? undefined,
            d2: d2 ?? undefined,
            d4: d4 ?? undefined,
            d7: d7 ?? undefined,
            d9: d9 ?? undefined,
            d10: d10 ?? undefined,
            charakaraka: charakaraka ?? undefined,
            vimsottari_dasa: vimsottari_dasa ?? undefined,
            narayana_dasa: narayana_dasa ?? undefined,
            queue_status: 'completed',
            queue_completed_at: new Date(),
          },
        });
        await writeLegacyColumnsThrough(db, kundli.id, { biodata, d1, d2, d4, d7, d9, d10, charakaraka, vimsottari_dasa, narayana_dasa });
        await processKundliUpload(db, userId);
        await db.auth.update({
          where: { id: userId },
          data: { kundli_added: true },
        });
        return { success: true, message: 'OK', kundli_id: kundli.id };
      } catch (err) {
        const msg = (err as Error)?.message || 'Upload failed';
        return { success: false, message: msg, kundli_id: null };
      }
    },
    async createChat(_parent: unknown, args: { category?: string | null }, context: GraphQLContext) {
      const result = withAuth(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { success: false, chat: null, error: result.error };
      }
      const { userId, prisma: db } = context;
      if (!userId)
        return { success: false, chat: null, error: 'Not authenticated' };
      try {
        await db.chat.updateMany({
          where: { user_id: userId },
          data: { is_active: false },
        });
        const chat = await db.chat.create({
          data: { user_id: userId, is_active: true, category: chatCategory(args?.category) },
        });
        return {
          success: true,
          chat: {
            id: chat.id,
            user_id: chat.user_id,
            name: chat.name,
            category: chat.category,
            is_active: chat.is_active,
            created_at: chat.created_at?.toISOString?.() ?? null,
          },
          error: null,
        };
      } catch (err) {
        return {
          success: false,
          chat: null,
          error: (err as Error)?.message || 'Server error',
        };
      }
    },
    async setChatPinned(_parent: unknown, { chatId, pinned }: { chatId: string; pinned: boolean }, context: GraphQLContext) {
      const result = withAuth(context, () => null);
      if (result && 'success' in result && !result.success) return { success: false, chat: null, error: result.error };
      const { userId, prisma: db } = context;
      if (!userId) return { success: false, chat: null, error: 'Not authenticated' };
      try {
        const chat = await db.chat.findFirst({ where: { id: chatId, user_id: userId } });
        if (!chat) return { success: false, chat: null, error: 'Not found' };
        const updated = await db.chat.update({ where: { id: chatId }, data: { pinned_at: pinned ? new Date() : null } });
        return {
          success: true,
          chat: { id: updated.id, user_id: updated.user_id, name: updated.name, category: updated.category, pinned: updated.pinned_at != null, is_active: updated.is_active, created_at: updated.created_at?.toISOString?.() ?? null },
          error: null,
        };
      } catch (err) {
        return { success: false, chat: null, error: (err as Error)?.message || 'Server error' };
      }
    },
    async setChatInactive(
      _parent: unknown,
      { chatId }: { chatId: string },
      context: GraphQLContext
    ) {
      const result = withAuth(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { success: false, chat: null, error: result.error };
      }
      const { userId, prisma: db } = context;
      if (!userId)
        return { success: false, chat: null, error: 'Not authenticated' };
      try {
        const chat = await db.chat.findFirst({
          where: { id: chatId, user_id: userId },
        });
        if (!chat) return { success: false, chat: null, error: 'Not found' };
        const updated = await db.chat.update({
          where: { id: chatId },
          data: { is_active: false },
        });
        return {
          success: true,
          chat: {
            id: updated.id,
            user_id: updated.user_id,
            name: updated.name,
            is_active: updated.is_active,
            created_at: updated.created_at?.toISOString?.() ?? null,
          },
          error: null,
        };
      } catch (err) {
        return {
          success: false,
          chat: null,
          error: (err as Error)?.message || 'Server error',
        };
      }
    },
    async addMessage(
      _parent: unknown,
      {
        chatId,
        question,
        aiAnswer,
      }: { chatId: string; question: string; aiAnswer: string },
      context: GraphQLContext
    ) {
      const result = withAuth(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { success: false, message: null, error: result.error };
      }
      const { userId, prisma: db } = context;
      if (!userId)
        return { success: false, message: null, error: 'Not authenticated' };
      try {
        const chat = await db.chat.findFirst({
          where: { id: chatId, user_id: userId },
        });
        if (!chat) return { success: false, message: null, error: 'Not found' };
        const message = await db.message.create({
          data: { chat_id: chatId, question, ai_answer: aiAnswer },
        });
        const messageCount = await db.message.count({
          where: { chat_id: chatId },
        });
        if (messageCount === 1) {
          const title = deriveChatTitleFromQuestion(question);
          if (title) {
            await db.chat.update({
              where: { id: chatId },
              data: { name: title },
            });
          }
        }
        return {
          success: true,
          message: {
            id: message.id,
            chat_id: message.chat_id,
            question: message.question,
            ai_answer: message.ai_answer,
            created_at: message.created_at?.toISOString?.() ?? null,
          },
          error: null,
        };
      } catch (err) {
        return {
          success: false,
          message: null,
          error: (err as Error)?.message || 'Server error',
        };
      }
    },
    async adminUpdateUser(
      _parent: unknown,
      { id, input }: { id: string; input: adminService.AdminUpdateUserInput },
      context: GraphQLContext
    ) {
      const result = withAdmin(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { success: false, error: result.error };
      }
      const { prisma: db } = context;
      try {
        await adminService.updateUser(db, id, input);
        return { success: true, error: null };
      } catch (err) {
        return {
          success: false,
          error: (err as Error)?.message || 'Update failed',
        };
      }
    },
    async adminRefreshUserKundli(
      _parent: unknown,
      { userId }: { userId: string },
      context: GraphQLContext
    ) {
      const result = withAdmin(context, () => null);
      if (result && 'success' in result && !result.success) {
        return { success: false, error: result.error };
      }
      const { prisma: db } = context;
      try {
        const kundliId = await enqueueKundliSync(db, userId);
        await scheduleKundliSync(kundliId, { prisma: db });
        return { success: true, error: null };
      } catch (err) {
        return { success: false, error: (err as Error)?.message ?? 'Server error' };
      }
    },
  },
};

export const schema = createSchema({
  typeDefs,
  resolvers,
});

export { resolvers };
