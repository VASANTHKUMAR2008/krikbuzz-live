# Krikbuzz Live — AI-Powered Real-Time Cricket Match Centre

A full-stack, mobile-first, real-time cricket broadcast application with continuous match simulation, WebSocket gap-free sequence replay, JWT authentication with RBAC, over-based predictions & live leaderboard, AI-moderated fan chat, and database-grounded **Ask the Match** AI.

---

## Architecture Overview

```text
krikbuzz-live/
├── docker-compose.yml        # PostgreSQL 16 + Redis 7
├── .env.example              # Environment variable template
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma     # PostgreSQL schema (User, Match, Ball, Prediction, ChatMessage)
│   │   └── seed.ts           # Admin, demo fan, and fixture seeding
│   ├── src/
│   │   ├── server.ts         # Shared HTTP + /ws + /socket.io server
│   │   ├── app.ts            # Express REST app + /api/health
│   │   ├── config/env.ts     # Env loader
│   │   ├── database/         # PrismaRepository (Postgres) + SqliteRepository (node:sqlite fallback)
│   │   ├── auth/             # JWT, bcrypt signup/login/me
│   │   ├── middleware/       # Auth & RBAC verification (never trusts client role)
│   │   ├── simulator/        # Continuous live cricket simulator (demo match)
│   │   ├── websocket/        # Redis Pub/Sub + /ws?matchId=...&since=... + Socket.IO
│   │   ├── matches/          # Match snapshots, balls, ask AI, summary, admin simulate
│   │   ├── predictions/      # Over-based predictions, locking, transactional scoring, leaderboard
│   │   ├── chat/             # Real-time fan chat, 5 msgs/10s limit, duplicate block, AI mod (422)
│   │   ├── ai/               # Gemini commentary, Ask the Match (DB-grounded), moderation
│   │   ├── types/            # Domain types & team rosters
│   │   └── utils/            # Pure cricket rules & scorecard engine
│   └── tests/
│       ├── api.test.ts       # Full REST API contract & security tests
│       ├── simulator.test.ts # Cricket rules, extras, overs, scoring, seq monotonicity
│       ├── websocket.test.ts # Reconnect replay ordering & deduplication test
│       └── load-test.ts      # 50-concurrent-client WebSocket load & latency benchmark
└── frontend/
    ├── public/               # PWA manifest, service worker, SVG icon
    └── src/
        ├── components/       # Broadcast UI, BallBadge, TeamCrest, MatchCard, Navbar
        │   └── match/        # ScoreboardHeader + 6 Match Centre tabs
        ├── pages/            # Landing, Matches, MatchCentre, Leaderboard, Login, Signup, Admin
        ├── hooks/            # useLiveMatch (auto-reconnect WS replay with seq cursor)
        ├── context/          # AuthContext, ToastContext
        ├── services/         # Typed REST client + offline scorecard cache
        ├── types/
        └── utils/
```

---

## Quick Start

### 1. Environment Variables
Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Key variables:
- `DATABASE_URL` — PostgreSQL connection string (leave blank or set `DB_MODE=sqlite` if running locally without Docker).
- `REDIS_URL` — Redis URL for multi-instance WebSocket pub/sub (`in-memory` fallback if unreachable in single-node dev).
- `JWT_SECRET` — Strong secret string for signing JWT tokens.
- `GEMINI_API_KEY` — Optional backend-only Gemini API key. Never put this in `frontend/`. When unset, deterministic fallbacks keep commentary, Ask the Match, and moderation fully operational.
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — Initial admin account bootstrapped on startup / seed.

### 2. Install Dependencies

```bash
npm --prefix backend install
npm --prefix frontend install
```

### 3. Database Setup (Docker — PostgreSQL + Redis)

```bash
docker compose up -d
npm --prefix backend run prisma:generate
npm --prefix backend run prisma:push
npm --prefix backend run prisma:seed
```

> **Zero-Docker Local Dev Mode**: If PostgreSQL/Redis aren't running locally, `DB_MODE=auto` automatically falls back to a persistent ACID local SQLite database (`backend/data/krikbuzz.db` via Node 24's built-in `node:sqlite`) with identical `UNIQUE` constraints, indexes, and transactional prediction scoring, and in-memory Pub/Sub for single-node WebSocket fan-out.

### 4. Start Backend & Frontend

Terminal 1 (Backend on `http://localhost:4000`):
```bash
npm run dev:backend
```

Terminal 2 (Frontend on `http://localhost:5173`):
```bash
npm run dev:frontend
```

The `demo` match (`India vs Australia — 1st T20I`) starts automatically on backend startup and generates a realistic ball every ~2.8 seconds with strictly increasing `seq` numbers.

---

## Default Accounts

- **Admin Account** (seeded via env vars):
  - Email: `admin@krikbuzz.live`
  - Password: `Admin@12345`
- **Demo Fan Account**:
  - Email: `arjun@krikbuzz.live`
  - Password: `Fan@12345`

Public signup (`POST /api/auth/signup`) always assigns role `FAN` on the backend regardless of any role field sent by the client.

---

## REST API Contract

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | `{ status: "ok", database, pubsub, ai, ... }` |
| `POST` | `/api/auth/signup` | Public | Register FAN account (`{ name, email, password }`) |
| `POST` | `/api/auth/login` | Public | Login (`{ email, password }`) → `{ token, user }` |
| `GET` | `/api/auth/me` | Bearer | Current authenticated user |
| `GET` | `/api/matches` | Public | List live, upcoming, completed matches with summaries |
| `GET` | `/api/matches/:id` | Public | Full match snapshot (scorecard, players, partnership) |
| `GET` | `/api/matches/:id/balls?since=100` | Public | `{ balls: [...] }` in ascending `seq` order |
| `GET` | `/api/matches/:id/predictions` | Optional | Current open over, lock status, poll, user history |
| `POST` | `/api/matches/:id/predictions` | Bearer | Submit prediction `{ innings, over, bucket }` (`409` if locked/duplicate) |
| `GET` | `/api/matches/:id/leaderboard` | Public | Live ranked prediction leaderboard |
| `GET` | `/api/matches/:id/chat?limit=60` | Public | Recent fan chat messages & online count |
| `POST` | `/api/matches/:id/chat` | Bearer | Send chat (`422` moderated/spam, `429` >5 msgs/10s) |
| `POST` | `/api/matches/:id/ask` | Public | Database-grounded AI answer `{ question }` → `{ answer, grounded, refusal }` |
| `GET` | `/api/matches/:id/summary` | Public | AI innings summary with 3 verified highlights |
| `POST` | `/api/matches/:id/simulate` | ADMIN | `{ action: "start" | "stop" | "step" | "reset" | "new_innings" }` |

### WebSocket Endpoints
- **Native WebSocket**: `ws://localhost:4000/ws?matchId=demo&since=100`
  - Replays all balls with `seq > since` in strictly ascending order **before** releasing buffered live deliveries.
  - Strictly deduplicates by `seq`.
- **Socket.IO**: `http://localhost:4000/socket.io` (query `matchId`, `since`).

---

## Anti-Hallucination Design (Ask the Match)
1. Classifies user question intent and extracts relevant entities.
2. Fetches verified match statistics strictly from database (`computeMatchSnapshot`).
3. Rejects out-of-scope topics (weather, toss, salaries, future winners) immediately with: `"I don't have enough verified match data to answer that question."`
4. When `GEMINI_API_KEY` is configured, sends only structured database JSON and runs numeric validation on the response; if any unsupported multi-digit number appears, falls back to the deterministic verified answer.

---

## Scaling to 100,000 Concurrent Fans (Architecture Plan)
*Note: Only 50 concurrent WebSocket clients were load-tested locally; 100k capacity is an architectural blueprint, not a claimed benchmark.*

1. **CDN & Edge**: Serve the Vite static bundle, icons, and cacheable read-only match metadata via CDN.
2. **Load Balancer & Stateless API Tier**: Horizontal scaling of Express REST API instances behind an L7 load balancer.
3. **Dedicated WebSocket Gateways**: Separate WS fan-out pods with OS file-descriptor tuning and sticky-free horizontal scaling.
4. **Redis Pub/Sub / Streams**: Single ball commit publishes to Redis (`krikbuzz:match:*`); every WS gateway fans out to its local sockets. Redis Streams or Kafka handles higher throughput replay hot-paths.
5. **PostgreSQL Primary + Read Replicas**: Write simulator balls, predictions (transactional), and chat to primary; route `GET /api/matches/:id/balls?since=...` replay reads and leaderboard queries to read replicas backed by `(matchId, seq)` composite B-tree index.

---

## Tests & Verification

```bash
npm test
npm run loadtest
npm run build
```

Verified locally:
- **4/4 backend tests passed**:
  - `API contract: health, auth, roles, predictions, chat, moderation, rate-limit, ask AI`
  - `Cricket rules: legal ball counting, wides/no-balls, overs, wickets, extras, prediction scoring`
  - `Simulator generates strictly increasing seq numbers and accurate snapshots`
  - `WebSocket reconnect replay sends missed balls in ascending order with zero duplicates`
- **50-client WebSocket load test**:
  - 50/50 clients connected and received all 8 balls (3 replayed + 5 live) in exact order
  - 0 duplicates detected
  - Delivery latency: **p50 12ms · p95 16ms · max 17ms**

---

## Known Limitations
- Local verification environment did not have Docker, PostgreSQL, or Redis binaries installed, so live runtime tests executed against the built-in `node:sqlite` repository and in-memory Pub/Sub adapter; `PrismaRepository` and `ioredis` Pub/Sub are fully implemented and ready for Docker/Postgres/Redis deployment.
- `GEMINI_API_KEY` was not set in the local environment, so AI commentary, Ask the Match, and moderation ran using their built-in deterministic fallbacks (Gemini REST integration activates automatically once `GEMINI_API_KEY` is provided).
- Continuous match archiving creates clean reset cycles keeping `seq` strictly monotonic; long-running multi-day production deployments should periodically partition/archive old `balls` rows to cold storage.
