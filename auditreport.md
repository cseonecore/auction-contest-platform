# Bid2Build — Rulebook Compliance Audit

**Audit type:** Read-only. No repository files, migrations, database rows, configuration, or deployments were changed.  
**Sources:** Attached rulebook PDF (extracted text, page-cited), repository at `f598d16`, and live Supabase schema/data read through read-only REST queries.

---

## A. Overall Status

**Status: NOT READY for a rulebook-compliant event.**

The auction engine is substantially built and several core mechanics are correct: wallet deduction only on wins, server-authoritative timers, the two-problem cap, captain-only login, 3–4 member registration, and a single authoritative state feed for admin/projector.

However, multiple **rule-critical behaviours are wrong or missing**:

- The live auction is configured for **20-second opening clocks** and **10-point minimum raises**, not the rulebook’s **10 seconds** and **5-point raises**.
- The participant UI cannot place the required **opening bid of 10**, and its bid buttons produce raises of **+15/+20/+25/+30**, not the allowed **+5/+10/+15/+20**.
- The backend does **not enforce one win per round** in Rounds 1 and 2.
- Round 3 reopens **skipped problems**, although the rulebook says skipped problems never return.
- The **Hardcode Challenge is not implemented**.
- The **automated AI evaluator is not implemented**; judging is a single manual 0–100 score.
- The **Top-5-only bonus, tie-breakers, penalties, and per-round criteria weights are not implemented**.
- The submission flow does **not require a Vercel link**, does **not enforce README/team-form data**, and does **not submit both solutions together as one submission**.
- Final elimination is a **manual admin button**, not an automatic end-of-Round-3 action.

---

## B. Rulebook Comparison Table

| # | Rulebook requirement | Verdict | Evidence |
|---|---|---|---|
| 1 | 3–4 members per team; no solo entries | **PASS** | `app/app/api/register/route.ts:9-10`, `:513-526`. Live data: 30 teams, 115 members, all teams have 3 or 4 members. |
| 2 | One team per student / unique USN | **PASS** | `app/app/api/register/route.ts:675-697`; live data has no duplicate member emails. |
| 3 | Maximum 25 teams (p.20) / maximum 30 teams (p.4) / first 25 get in (p.6) | **CONFLICT** | The PDF itself conflicts: p.4 says “Maximum 30 teams”; p.20 says “maximum of 25 teams”; p.6 says “first 25 teams get in.” Live setting is `max_teams = 30`; live data has 30 teams. No waiting-list implementation: `register/route.ts:640-650` rejects after capacity. |
| 4 | 60 problems in total | **PASS** | Live data: 60 topics, 60 slots. Migration `042_total_question_cap_60.sql:8-33` enforces a 60-topic cap. |
| 5 | 100 bidding points per team, one wallet | **PASS** | Live setting `starting_wallet_balance = 100`; `011_auction_core.sql:493`. |
| 6 | Points deducted only when a problem is won | **PASS** | `038_auto_slot_progression.sql:461-560` deducts only in `settle_slot` Case B; `012_wallet_ledger.sql:95-214` uses an atomic ledger and a unique win-deduction index. |
| 7 | First bid is 10 points | **FAIL** | Backend allows `>= min_bid` (`024_captain_login_bidding.sql:200-203`), but the participant UI has no 10-point bid. Its buttons add increments to `minNextBid` (`ParticipantBiddingPanel.tsx:155-164`; `bid-presets.ts:8-14`), so the first clickable bid is 15. |
| 8 | Subsequent raises only +5, +10, +15, +20 over the current bid | **FAIL** | Backend accepts any integer `>= current + min_raise` (`024_captain_login_bidding.sql:204-210`). UI adds the increment to `current + min_raise`, not to `current` (`ParticipantBiddingPanel.tsx:155-164`; `bid-presets.ts:8-14`). With live `min_raise = 10`, the UI’s actual raises are +15/+20/+25/+30. |
| 9 | Clock starts at 10 seconds | **FAIL** | Live setting `opening_window_seconds = 20`; repo seed also sets 20 (`011_auction_core.sql:491`); `038_auto_slot_progression.sql:633` reads it. Rulebook p.21 requires 10. |
| 10 | Every bid adds 5 seconds | **PASS** | `024_captain_login_bidding.sql:228-243` extends `end_time` by `timer_extension_seconds`; live value is 5. |
| 11 | If nobody bids in the opening window, problem is skipped | **PASS** | `038_auto_slot_progression.sql:461-497` marks no-bid slots `skipped`; `029_restore_missing_functions.sql:181-249` settles expired slots server-side. |
| 12 | Highest bidder wins; all bids final | **PASS** | `024_captain_login_bidding.sql:190-193` blocks self-outbid; `038_auto_slot_progression.sql:500-560` settles the leader. No bid-retraction RPC exists. |
| 13 | Teams may win a maximum of one problem in each of Rounds 1 and 2 | **FAIL** | `024_captain_login_bidding.sql:137-156` only checks the total two-problem cap; there is no per-round cap. `038_auto_slot_progression.sql:417-561` also has no per-round win check. UI explicitly says multiple wins are allowed (`bid-validation.ts:21`, `:84`). |
| 14 | A team with two problems after Rounds 1–2 cannot participate in Round 3 | **PASS** | `024_captain_login_bidding.sql:150-156`; `bid-validation.ts:68-73`. |
| 15 | Only teams that won exactly one problem after Rounds 1–2 are eligible for Round 3 | **CONFLICT** | PDF p.21 says “won only one problem.” The prompt’s confirmed decision reportedly says “fewer than two” (0 or 1). Implementation allows 0-win teams: `024_captain_login_bidding.sql:150-156` blocks only `>= 2`. This must be resolved explicitly against the confirmed decision. |
| 16 | Every team must acquire two problems by the end of Round 3 or be eliminated | **PARTIAL** | `finalize_round_3_eliminations` correctly eliminates `< 2` (`029_restore_missing_functions.sql:244-330`), but it is only invoked by an admin button (`adminAuctionService.ts:100-112`; `useAdminAuctionActions.ts:145-152`; `AdminAuctionRoom.tsx:1229-1236`, `:1438`). `end_auction_session` does not call it (`015_auction_engine.sql:1139-1187`). No automatic end-of-round invocation exists. |
| 17 | Skipped problems do not return at any point | **FAIL** | `038_auto_slot_progression.sql:234-238` explicitly reopens `skipped` slots in Round 3; `023_three_round_auction.sql:223-226` also allows opening `skipped` slots. This directly contradicts PDF p.21. |
| 18 | Round 3 is a recovery auction for teams needing a second problem | **PARTIAL** | Auto-progression reopens skipped/pending Round 3 slots (`038_auto_slot_progression.sql:231-245`), but the manual `advance_auction` path only selects `status = 'pending'` for the current round (`043_fix_advance_auction_settings_column.sql:63-74`, `:161-172`). Admin and auto paths are inconsistent. |
| 19 | Build window 75 minutes, last 20 minutes for submission | **PASS** | Base `solving_timer_seconds = 4500`; `028_team_dev_timers.sql:44-57`; submission window opens at deadline minus 20 minutes (`028_team_dev_timers.sql:9`, `:235-247`). |
| 20 | Bonus time extends the team’s individual submission deadline | **PASS** | `028_team_dev_timers.sql:52-57`, `:67-80`; `bonus_transactions` summed into the team duration. |
| 21 | Hardcode Challenge: 3 questions, 1 attempt each, +5 minutes each, max 15 minutes | **FAIL** | Tables exist but are empty and unused: `002_add_remaining_tables.sql:4-22`. No challenge route, page, RPC, attempt tracking, answer checking, or +5-minute award. Live DB has 0 `challenge_problems` and 0 `challenge_solves`. Only marketing text exists (`EventTimeline.tsx:90-98`, `FaqAccordion.tsx:77-79`, `HowItWorks.tsx:56-57`). |
| 22 | Sharing answers results in a 25-point penalty | **FAIL** | No penalty table, penalty field, or penalty logic. `evaluations` only has `score`/`report` (`002_add_remaining_tables.sql:35-44`). |
| 23 | Submit both solutions together through the official portal | **PARTIAL / FAIL** | UI renders two per-slot forms (`app/app/submit/page.tsx:436-439`), but each is a separate POST/record (`submission/route.ts:304-347`). The API also enforces “only one final submission per team” once one solution is approved/evaluated (`submission/route.ts:251-285`), which can block the second solution. No combined two-solution submission exists. |
| 24 | Each solution has a separate GitHub repo, README, mandatory Vercel link, and team-form details | **FAIL** | Schema stores only `repository_url` and optional `live_url` (`002_add_remaining_tables.sql:24-33`; `014_bonus_time.sql:23`). No README field/check and no team-form data. Vercel is optional: `submission/route.ts:117-122`, `:343`; UI labels it “(Optional)” (`submit/page.tsx:597-598`). |
| 25 | No resubmissions; first valid submission is final | **PASS** | `submission/route.ts:328-336` rejects any existing submission for the same slot with 409. |
| 26 | No submissions after the deadline; late submissions discarded | **PASS** | `submission/route.ts:184-189` rejects after the team deadline; `028_team_dev_timers.sql:94-115` applies DQ. |
| 27 | Automated AI evaluator opens Vercel, runs the same tests, checks repo/README, gives reasons | **FAIL** | No AI evaluator, browser runner, test runner, or repo/README checker exists. Judging is a manual single score: `app/app/admin/submissions/page.tsx:1257-1273`; `approve_submission` stores one `score` (`022_submission_evaluation_rpcs.sql:45-156`). |
| 28 | Per-round evaluation weights: R1 25/40/15/10/10; R2 15/60/10/10/5 | **FAIL** | No weighted criteria fields or calculations. `evaluations` has only `score` and `report` (`002_add_remaining_tables.sql:35-44`); admin UI accepts one total 0–100 score (`admin/submissions/page.tsx:1257-1273`). |
| 29 | Both solutions evaluated separately out of 100, combined max 200 | **PARTIAL** | Each submission can receive a 0–100 score (`022_submission_evaluation_rpcs.sql:71-73`), and scores are summed (`scoring.service.ts:55-66`). No explicit 200 cap, but two 100s naturally reach 200. The “both together” and second-solution enforcement issues above remain. |
| 30 | Top-5-only bonus: +1 per 10 unspent auction points | **FAIL** | `calculateRuleBook98Bonus` is applied to every team (`scoring.service.ts:78-90`; `submissionRules.ts:356-359`); there is no Top-5 gate. Admin leaderboard also applies it to all teams (`admin/submissions/page.tsx:508-520`). |
| 31 | Tie-breakers: combined Functionality, combined Design/Approach, fewer points spent, earlier submission | **FAIL** | Admin ranking sorts only by total score, then score, then remaining budget (`admin/submissions/page.tsx:516-520`). No Functionality/Design sub-scores or earlier-submission tie-break exist. |
| 32 | Final score = Problem 1 + Problem 2 + eligible bonus − penalties | **PARTIAL** | `scoring.service.ts:89` computes `score + projectedBonusPoints`; no penalties and no Top-5 eligibility. |
| 33 | Only the Captain can log in, bid, and submit | **PARTIAL** | Login is strictly captain-only (`login/route.ts:109-148`). But `place_bid` resolves any member row as a fallback and does not reject non-captains (`024_captain_login_bidding.sql:74-83`, `:110-117`). Submission resolves team from `members.id` with no captain check (`submission/route.ts:135-149`). A teammate with an Auth session could bid/submit. |
| 34 | A team may log in on any number of devices simultaneously | **PASS** | No active-session block is called. `markSingleDeviceSession` upserts and the new login wins (`login/route.ts:396-420`); `check_session_active` exists but is unused (`010_single_device_sessions.sql:47-77`). |
| 35 | Admin and projector show the same live auction state | **PASS** | Both read `get_live_auction_state()`: `app/app/api/auction/state/route.ts:12-16`; projector comment `app/app/projector/auction/page.tsx:10-11`. |
| 36 | Team registration credentials sent by email | **FAIL** | No email provider or send call exists in the registration route. The initial password is displayed on-screen instead (`RegistrationSuccess.tsx:126-136`). |
| 37 | Registration waitlist for teams beyond capacity | **FAIL** | Registration rejects once `totalRegistered >= maxTeams` (`register/route.ts:640-650`); no waitlist table or flow. |
| 38 | Official final results and prizes | **FAIL** | Only `/admin/results` exists, and it is a bidding-results table (`app/app/admin/results/page.tsx:9`), not final scoring/results. No public results page or prize assignment. |
| 39 | RLS protects hidden evaluation data and participant tables | **PASS (static)** | `004_rls_policies.sql:236-278` restricts submissions/evaluations to the owning team or admin; `018_rls_hardening.sql:39-51` revokes direct `challenge_problems` select and hides `test_cases`. |
| 40 | Public profile endpoint does not expose other teams’ private data | **FAIL (security)** | `app/app/api/team/profile/route.ts:21-65` accepts arbitrary `id`/`name` with no auth, then uses a service-role client to return members’ emails/phones and submissions (`:130-146`). |

---

## C. Critical Issues

### C1. Live auction settings contradict the rulebook
**Evidence:** Live `settings` query returned:
- `opening_window_seconds = 20` (rulebook: 10)
- `min_raise = 10` (rulebook: 5-point minimum raise; repo migration `021_auction_bugfixes.sql:63-65` intends 5)
- `min_bid = 10` (correct)
- `timer_extension_seconds = 5` (correct)
- `starting_wallet_balance = 100` (correct)

The repo’s `021_auction_bugfixes.sql:63-65` sets `min_raise` to 5, but the deployed database has 10. Either migration 021 was not applied or the value was later overwritten (for example by the admin settings form, whose default is 10: `SettingsForm.tsx:20-27`). Migration history could not be read, so the exact cause is **NOT VERIFIED**; the deployed effect is verified and is non-compliant.

**Impact:** The live auction cannot run the rulebook’s +5 raises, and the opening window is twice as long as specified.

---

### C2. The participant bidding UI cannot place legal rulebook bids
**Evidence:** `bid-presets.ts:8-14` adds the preset increment to `minNextBid`. `ParticipantBiddingPanel.tsx:155-164` uses that result directly. `bid-validation.ts:58-59` defines `minNextBid = currentBid + minRaise` (or `minBid` when current is 0).

With live `min_raise = 10`:
- First bid buttons: 15, 20, 25, 30 — **no 10-point opening bid**
- Later bid buttons: current + 15, +20, +25, +30 — **not the allowed +5/+10/+15/+20**

The backend also does not restrict amounts to the four allowed increments: `024_captain_login_bidding.sql:200-210` accepts any integer `>= current + min_raise`.

**Impact:** Teams are forced to overbid, and the auction’s economic rules are not the rulebook’s rules.

---

### C3. One-win-per-round is not enforced
**Evidence:** `024_captain_login_bidding.sql:137-156` checks only total wins `< 2`. There is no `round` condition. `038_auto_slot_progression.sql:417-561` settles any leader without a per-round win check. The UI explicitly permits multiple wins per round (`bid-validation.ts:21`, `:84`).

**Impact:** A team can win two problems in Round 1, which the rulebook explicitly forbids. This also distorts the intended 10+10+40 slot distribution.

---

### C4. Round 3 reopens skipped problems
**Evidence:** `038_auto_slot_progression.sql:234-238` selects `s.status = 'skipped'` when `round = 3`; `023_three_round_auction.sql:223-226` allows `open_slot` on `skipped`. Rulebook p.21 says skipped problems do not return at any point.

**Impact:** The platform’s “Round 3 recovery” can re-auction problems the rulebook says are permanently gone. If the organizers intentionally decided to recover skipped problems, this is a confirmed-decision conflict that must be documented; as written against the PDF, it is a fail.

---

### C5. Hardcode Challenge is absent
**Evidence:** `002_add_remaining_tables.sql:4-22` defines `challenge_problems` and `challenge_solves`, but there is no route, page, RPC, attempt tracker, answer checker, or bonus award. Live DB has 0 rows in both tables. The only references are marketing copy (`EventTimeline.tsx:90-98`; `FaqAccordion.tsx:77-79`; `HowItWorks.tsx:56-57`) and a read of `challenge_solves` for a “solved questions” count (`scoring.service.ts:38`, `:68-71`).

**Impact:** The +5-minute-per-correct-answer / max-15-minute mechanic cannot be run. The existing `bonus_transactions` are judge-granted after submission approval (`014_bonus_time.sql:95-160`), not the Hardcode Challenge.

---

### C6. The automated AI evaluator is not implemented
**Evidence:** `approve_submission` stores one manual score (`022_submission_evaluation_rpcs.sql:45-156`). The admin review modal accepts one 0–100 number (`admin/submissions/page.tsx:1257-1273`). No browser automation, Vercel check, repo/README check, test runner, or AI provider integration exists.

**Impact:** The rulebook’s “automated AI evaluator opens your Vercel site, runs the same tests, checks repo and README, and gives a reason for every score” is not delivered.

---

### C7. Scoring is not rulebook-compliant
**Evidence:** `scoring.service.ts:34-95` sums completed evaluation scores and adds `calculateRuleBook98Bonus` for **every** team. `calculateRuleBook98Bonus` is `floor(unspent / 10)` (`submissionRules.ts:356-359`). There is:
- no Top-5 gate,
- no per-round weights,
- no Functionality/Design sub-scores,
- no tie-breakers,
- no penalties,
- no explicit 200 cap.

Admin ranking sorts by total, then score, then remaining budget (`admin/submissions/page.tsx:516-520`), not by the rulebook’s tie-break order.

**Impact:** Final rankings can differ materially from the rulebook, especially for teams outside the Top 5 and for ties.

---

### C8. Submission flow does not meet the “both solutions, mandatory Vercel, README, team form” rule
**Evidence:** The schema stores only `repository_url`, optional `live_url`, and `submitted_by` (`002_add_remaining_tables.sql:24-33`; `014_bonus_time.sql:23`). The API makes `liveUrl` optional (`submission/route.ts:117-122`, `:343`); the UI labels it “(Optional)” (`submit/page.tsx:597-598`). There is no README field, README check, or team-form data. The API enforces “only one final submission per team” after approval/evaluation (`submission/route.ts:251-285`), and each solution is a separate POST (`:304-347`), not one combined submission containing both.

**Impact:** A team can submit without a Vercel link or README evidence, and the second solution can be blocked if the first is approved before the second is submitted.

---

### C9. Captain-only enforcement is incomplete on the backend
**Evidence:** Login is captain-only (`login/route.ts:109-148`). But:
- `place_bid` resolves any member row as a fallback and never rejects a non-captain (`024_captain_login_bidding.sql:74-83`, `:110-117`).
- `submission/route.ts:135-149` resolves the team from `members.id` only; it never calls `is_team_captain()`.

**Impact:** If a teammate obtains an Auth session by any route, they can bid and submit, violating “Only the Captain can log in, bid, and submit.”

---

### C10. Final eliminations are manual
**Evidence:** `finalize_round_3_eliminations` exists (`029_restore_missing_functions.sql:244-330`) but is only called from the admin service (`adminAuctionService.ts:100-112`) and the admin UI button (`AdminAuctionRoom.tsx:1229-1236`, `:1438`). `end_auction_session` (`015_auction_engine.sql:1139-1187`) and the auto-progression completion path (`038_auto_slot_progression.sql:247-274`) do not call it.

**Impact:** If the operator forgets the button, teams with fewer than two problems are not eliminated. The rulebook requires elimination by the end of Round 3.

---

### C11. Public profile endpoint leaks other teams’ data
**Evidence:** `team/profile/route.ts:21-65` accepts arbitrary `id` or `name` without authentication, then uses a service-role client. It returns member emails/phones (`:130-146`), wallet balance, won slots, and submissions. This bypasses the RLS model that otherwise protects these tables.

**Impact:** Any unauthenticated caller can enumerate teams and read participant contact data and submission links. This is a security/privacy defect independent of the rulebook.

---

## D. Missing Features

1. **Hardcode Challenge** — no questions, attempts, answer checking, +5-minute awards, 15-minute cap, or 25-point sharing penalty. (`002_add_remaining_tables.sql:4-22`; live DB 0 rows.)
2. **Automated AI evaluator** — no Vercel/repo/README/test automation or AI scoring. (`admin/submissions/page.tsx:1257-1273`.)
3. **Per-round evaluation weights** — no 25/40/15/10/10 or 15/60/10/10/5 model. (`002_add_remaining_tables.sql:35-44`.)
4. **Top-5-only bonus gate** — bonus is applied to all teams. (`scoring.service.ts:78-90`.)
5. **Tie-breakers** — no combined Functionality, combined Design/Approach, fewer-spent, or earlier-submission ordering. (`admin/submissions/page.tsx:516-520`.)
6. **Penalties** — no 25-point sharing penalty or any penalty field. (`002_add_remaining_tables.sql:35-44`.)
7. **Mandatory Vercel link** — optional in API and UI. (`submission/route.ts:117-122`, `:343`; `submit/page.tsx:597-598`.)
8. **README enforcement** — no README field or check. (`002_add_remaining_tables.sql:24-33`.)
9. **Team-form details** — not captured. (Same schema.)
10. **Combined two-solution submission** — two separate per-slot records instead. (`submission/route.ts:304-347`; `submit/page.tsx:436-439`.)
11. **Registration waitlist** — capacity overflow is rejected, not waitlisted. (`register/route.ts:640-650`.)
12. **Email delivery of Team ID/password** — credentials are shown on-screen, not emailed. (`RegistrationSuccess.tsx:126-136`.)
13. **Official final results page / prize assignment** — only admin bidding results exist. (`app/app/admin/results/page.tsx:9`.)
14. **Public results announcement** — no route/page.
15. **Plagiarism/secret-deal/password-scanning enforcement** — no implementation (may be organizer-manual).

---

## E. DB / Migration Status

### What was verified read-only
The live Supabase project (`qqbuauryvhgssmmxiiuh`, “bid2build”) was queried through the service-role REST API. No writes were performed.

**Live schema objects present:**
- `submissions.live_url` — migration 014 applied.
- `teams.dev_addon_seconds`, `teams.dq_at` — migration 028 applied.
- `auction_slot_progressions` — migration 038 applied (table exists, empty).
- `topics.round` — migration 041 applied.

**Live RPCs present (OPTIONS check):**
`get_bidding_results`, `finalize_round_3_eliminations`, `advance_auction`, `complete_next_auction_transition`, `get_team_dev_status`, `get_contest_flow_state`, `approve_submission`, `get_live_auction_state`, `open_slot`, `place_bid`.

**Live data:**
- Teams: **30**
- Members: **115** (25 teams of 4, 5 teams of 3; no duplicate emails)
- Topics: **60**
- Slots: **60** — R1: 10 pending, R2: 10 pending, R3: 40 pending
- Submissions: **0**
- Evaluations: **0**
- Wallet transactions: **0**
- Bonus transactions: **0**
- Team eliminations: **0**
- Challenge problems: **0**
- Challenge solves: **0**

**Live settings (critical):**
| Setting | Live value | Rulebook / repo intent |
|---|---:|---|
| `min_bid` | 10 | 10 ✅ |
| `min_raise` | **10** | 5 ❌ (`021_auction_bugfixes.sql:63-65`) |
| `opening_window_seconds` | **20** | 10 ❌ |
| `timer_extension_seconds` | 5 | 5 ✅ |
| `starting_wallet_balance` | 100 | 100 ✅ |
| `bonus_points_rate` | 1 per 10 | 1 per 10 ✅ (`032_ten_coins_per_bonus_point.sql`) |
| `solving_timer_seconds` | 4500 | 75 minutes ✅ |
| `max_teams` | 30 | PDF conflict: p.4 says 30, p.20 says 25 |
| `registration_open` | false | pre-event state |
| `submissions_enabled` | false | pre-event state |
| `auction_status` | PAUSED | pre-event state |
| `elimination_enabled` | false | unused by elimination RPCs |

### Migration status conclusion
- The live schema is **mostly current**: objects from migrations 014, 028, 038, and 041 are present, and the latest RPCs exist.
- However, **live configuration does not match the repository’s migration intent** for `min_raise` (10 vs 5) and does not match the rulebook for `opening_window_seconds` (20 vs 10).
- The migration history table (`supabase_migrations.schema_migrations`) was **not queried**, so the exact applied-migration list is **NOT VERIFIED**.
- Because the auction has not run (all slots pending, zero bids/transactions), **end-to-end runtime behaviour is NOT VERIFIED**. The findings above are from code review plus live schema/config inspection.

---

## F. Final Verdict

**The platform is not ready to run the rulebook’s contest as specified.**

The auction foundation is real and largely well-engineered — atomic wallet ledger, server-side expiry, captain login, two-problem cap, registration validation, and a shared state feed. But the event would currently run with **the wrong clock, the wrong minimum raise, illegal bid buttons, no one-win-per-round enforcement, a Round 3 that resurrects skipped problems, no Hardcode Challenge, no AI evaluator, and non-compliant scoring**.

### Minimum must-fix list before the event
1. Set live `opening_window_seconds = 10` and `min_raise = 5`.
2. Fix the participant bid buttons to offer **10** as the opening bid and **current + 5/10/15/20** thereafter; restrict the backend to those amounts.
3. Enforce **one win per round** in Rounds 1 and 2, in both `place_bid` and `settle_slot`.
4. Decide and document the Round 3 eligibility conflict (**exactly one win** per PDF vs **fewer than two** per confirmed decision).
5. Stop reopening skipped problems in Round 3, or formally record the decision to override PDF p.21.
6. Implement the Hardcode Challenge (questions, one attempt, +5 min each, max 15, 25-point penalty).
7. Implement the rulebook scoring model: per-round weights, Top-5-only bonus, tie-breakers, penalties, 200 cap.
8. Require a Vercel link and README/team-form evidence; support both solutions as one submission or explicitly document the two-record design.
9. Enforce captain-only bidding/submission in the database/API, not just at login.
10. Automate `finalize_round_3_eliminations` at the end of Round 3, or make the manual step a mandatory, audited gate.
11. Fix the public profile endpoint so unauthenticated callers cannot read other teams’ member data.

Until items 1–4 and 6–7 are resolved, the platform cannot be considered rulebook-compliant.
