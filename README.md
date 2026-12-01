# Bid2Build – Auction Contest Platform

> **🚀 Live Website:** [https://bid2build-cse.vercel.app](https://bid2build-cse.vercel.app)

Web-based App Development Auction Contest platform for team registration, live bidding, submissions, and evaluation. Organized by MITE 5CSE1 × Dev Studio.

## Overview

Bid2Build is a platform for managing an app development auction contest. Teams register, participate in multi-round topic auctions, develop applications within the allotted time, and submit their projects for evaluation. The platform combines a Next.js web app with a Supabase (PostgreSQL) backend that is the single source of truth for auction state, wallets, timers, and scoring.

Core contest flow:

1. **Registration** – teams of 3–4 members register (captain login via USN).
2. **Auction** – admins run a 3-round auction; teams bid contest points on problem statements.
3. **Development** – per-team dev timers with submission windows and automatic DQ.
4. **Submission** – teams submit one selected solution (GitHub + Vercel link).
5. **Evaluation** – judges score submissions; unspent coins convert to bonus points.

## Tech Stack

| Technology | Purpose |
|---|---|
| Next.js 16 (App Router) | Web application |
| React 19 | UI development |
| TypeScript | Type safety |
| Tailwind CSS 4 | Styling |
| Supabase PostgreSQL | Database |
| Supabase Auth | Authentication |
| Supabase Realtime | Live auction updates |
| Supabase Storage | File storage |
| Vercel | Deployment |
| Vitest | Unit tests |
| pg (pglite) | Local SQL validation |

## Project Structure

```text
auction-contest-platform/
├── app/                          # Next.js application
│   ├── app/                      # App Router pages & API routes
│   │   ├── page.tsx              # Landing page
│   │   ├── login/                # Team login
│   │   ├── register/             # Team registration
│   │   ├── auction/              # Participant auction arena
│   │   ├── profile/              # Team profile & dev timer
│   │   ├── submit/               # Submission portal
│   │   ├── admin/                # Admin console
│   │   │   ├── auction/          # Auction control
│   │   │   ├── registration/     # Registration management
│   │   │   ├── submissions/      # Submissions & evaluation
│   │   │   ├── results/          # Results & scoring
│   │   │   └── settings/         # Contest settings
│   │   ├── projector/auction/    # Auditorium/projector display
│   │   └── api/                  # Server routes (auth, auction, submission, team)
│   ├── features/                 # Feature modules
│   │   ├── auction/              # Auction UI, hooks, services, utils
│   │   ├── admin/                # Admin services & components
│   │   ├── registration/         # Registration flow
│   │   ├── submission/           # Submission utils (CSV, rules)
│   │   ├── scoring/              # Competition scoring & realtime
│   │   ├── projector/            # Projector display
│   │   └── auth/                 # Auth components
│   ├── components/               # Shared & landing components
│   ├── lib/                      # Supabase clients (browser/server)
│   ├── tests/                    # Vitest unit tests
│   ├── scripts/                  # Migration, engine, bugfix & smoke scripts
│   └── types/                    # Shared TypeScript types
├── supabase/
│   ├── migrations/               # 001–041 SQL migrations
│   ├── config.toml
│   └── test_auction_flow.sql
├── docs/                         # Architecture, runbooks, reports
└── README.md
```

## Feature Modules

- **Registration & Profile** – team registration (3–4 members), captain identity, USN-based login, profile & dev timer card.
- **Auction Engine** – 3-round multi-slot auction with bidding, wallets, eliminations, bonus time, realtime events, and a projector view.
- **Automatic Slot Progression** – backend-authoritative 5-second advance between slots within a round (migration 038).
- **Admin Console** – session/item lifecycle, both clocks (bidding/solving), eliminations, judging, settings, CSV export.
- **Submission & Dev Timers** – per-team dev timers, submission windows, automatic DQ, late-submission rejection (migration 028).
- **Scoring** – competition score from evaluations; unspent coins convert to bonus points (10 coins = 1 point).
- **Projector** – read-only auditorium display of live auction state.

## Module Ownership

| Developer | Module |
|---|---|
| Anush | Auction |
| Abhiram | Registration & Profile |
| Akash N | Submission |
| Darshan R | Admin |

UI designs are provided through Figma. Developers implement their respective modules based on finalized designs.

## Local Development

### Prerequisites

- Node.js 20+
- npm
- Git
- (Optional) Supabase CLI for database operations

### Setup

```bash
git clone https://github.com/cseonecore/auction-contest-platform.git
cd auction-contest-platform/app
npm install
```

Create an `.env.local` file inside `app/`:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
# (or NEXT_PUBLIC_SUPABASE_ANON_KEY)
SUPABASE_SERVICE_ROLE_KEY=
```

Run the development server:

```bash
npm run dev
```

Open http://localhost:3000

## Supabase

The project uses Supabase for:

- PostgreSQL database
- Authentication
- Realtime updates
- Storage
- Database functions (SECURITY DEFINER RPCs)
- Row Level Security

Database migrations are maintained in `supabase/migrations/` (001–041). Apply with `supabase db push` or run individual files. See `docs/auction-migration-runbook.md` and `docs/supabase-migration-runbook.sql` for deployment guidance.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run test` | Vitest unit tests |
| `npm run test:watch` | Vitest watch mode |
| `npm run test:sql` | Validate migrations (pglite) |
| `npm run test:engine` | Auction engine scenario tests |
| `npm run test:bugfixes` | Bugfix regression suite |
| `npm run test:all` | Run all test suites |
| `npm run check:rpcs` | Verify live RPC availability |

## Testing

- **Unit tests** (Vitest): bid validation, bid presets, leaderboard, submission CSV, timer utils, USN, registration/login.
- **SQL validation**: all migrations run against pglite.
- **Engine tests**: auction lifecycle, bidding, wallets, eliminations, bonus time, auto slot progression.
- **Bugfix suite**: regression scenarios for auction edge cases.

## Architecture Highlights

- PostgreSQL is the only authority; the browser never decides auction state or balances.
- All state changes are `SECURITY DEFINER` functions with validation and audit logging.
- Participant, admin, and projector views all read the same `get_live_auction_state()` RPC and event stream.
- Bidding uses row-level locking (`SELECT … FOR UPDATE`) to serialize concurrent bids.
- Wallets are an append-only ledger; losing bids are free.
- Two separate clocks: bidding clock (`slots.end_time`) and solving clock (`auction_sessions.timer_ends_at`).
- Realtime via `public.auction_events` (debounced client re-reads).

See `docs/auction-architecture.md` and `docs/auction-realtime-events.md` for details.

## Development Workflow

1. Clone the repository.
2. Create a feature branch.
3. Implement your assigned module.
4. Test locally (`npm run test:all`).
5. Commit and push your branch.
6. Create a Pull Request.
7. Review and merge into `main`.

## Current Development Status

### Completed

- Next.js application initialized and deployed (Vercel).
- Supabase project configured; schema and migrations (001–041) applied.
- RLS enabled with baseline and hardened policies.
- Registration and profile module (team registration, captain login, USN normalization).
- Auction engine: bidding, wallets/ledger, eliminations, bonus time, timers, realtime.
- 3-round auction flow with automatic slot progression (migration 038).
- Submission module: per-team dev timers, submission windows, DQ handling, CSV export.
- Admin dashboard: auction control, registration management, submissions/evaluation, results, settings.
- Projector/auditorium display.
- Scoring and bonus-point conversion.
- Test suites (Vitest, SQL, engine, bugfixes) passing.

### Pending / Notes

- AI evaluation service (if applicable) is not yet implemented in-repo.
- Live deployment may require applying the latest migrations (026–041) to the target Supabase project.

## Repository

GitHub: https://github.com/cseonecore/auction-contest-platform

Live Deployment: https://bid2build-cse.vercel.app/

---

**Project:** Bid2Build  
**Team:** CSEONECORE