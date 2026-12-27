# 25 · Question limit of 5 for accounts registered in November and December 2026

**Date:** 2026-12-25. **Asked by:** Sachin ("Restrict the accounts that setup / registered in November and December to 5
questions"). **Done by:** Claude Code session "December agent cost analysis".

**What:** `billing_accounts.question_quota` set to 5 on the live database for the 13 accounts created from 2026-11-01
to 2026-12-25. Accounts with no billing row get one. One `admin_actions` row per account (`quota.set`, `actor_kind`
`cli`), the same shape the Admin app writes.

**Why:** to limit Gemini spend from new accounts. The free plan default is 20 (`PLAN_FREE_QUESTIONS`).

**Meaning of the limit:** the system counts per calendar month (UTC), so this is 5 questions a month, not 5 for the life
of the account. Accounts registered after this change still get 20.

## Before (read 2026-12-25)

| Account | Registered | Billing row | Limit | Used this month |
|---|---|---|---|---|
| c32e2dc3, d6324704, 3b49fe3b, 3a51874d (Sachin's test accounts) | Nov | none | default 20 | 0 |
| 9ef36c78, eb93c1c3 (Sachin's test accounts) | Nov | yes | 20 | 1 each (November) |
| 05bc0c67, 0ad28f4d | Nov | yes | 20 | 3, 1 (November) |
| 78f332c3, 1a0d8604 | Nov | none | default 20 | 0 |
| 63369172 (seed script account, inactive) | Nov | none | default 20 | 0 |
| 8a085ebd | Dec | yes | 20 | 1 (December) |
| 5c4a5043 | Dec | none | default 20 | 0 |

## Undo

In the Admin app, "restore default" on each account. Or set `question_quota = 20` on the rows that had one and delete the
seven rows this created (`c32e2dc3`, `d6324704`, `3b49fe3b`, `3a51874d`, `78f332c3`, `1a0d8604`, `63369172`, `5c4a5043`
had none before).

## After

Run 2026-12-25 (about 21:53 local). One transaction. Verified by query: 13 of 13 accounts have `question_quota = 5`, 13
`admin_actions` rows written. No account was paid, so none was skipped. Live enforces the stored column
(`src/billing/questionGate.ts`, `quota()`), so no deploy is needed.
