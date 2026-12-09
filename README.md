# Delivery CRM

[![CI](https://github.com/krishnan15599/Delivery-CRM/actions/workflows/ci.yml/badge.svg)](https://github.com/krishnan15599/Delivery-CRM/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_15+-3FCF8E?logo=supabase&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4.8-010101?logo=socketdotio&logoColor=white)

A multi-tenant, full-stack **Delivery Operations & Courier CRM** built for logistics companies, hubs, merchants, and field riders. Includes real-time Socket.IO chat, Web Push PWA notifications, an external merchant e-commerce API, a public customer tracking portal, a demo storefront (**FreshKart**), and a role-aware **Gemini AI Assistant** with **ElevenLabs TTS** and multi-language auto-translation.

---

## Live Links & Demo

| Resource | URL |
| :--- | :--- |
| **Live Web App (Vercel)** | https://delivery-crm-eight.vercel.app |
| **Backend API (Render)** | https://delivery-crm-7fl4.onrender.com/api |
| **API Health Check** | https://delivery-crm-7fl4.onrender.com/api/health |
| **Demo Storefront (FreshKart)** | https://delivery-crm-eight.vercel.app/demo-shop |
| **Public Order Tracking** | `https://delivery-crm-eight.vercel.app/track/<trackingToken>` |

> **Note:** The backend is hosted on Render's free tier; the first request after inactivity may take ~30–60s to wake up (the login flow handles up to a 70s cold-start timeout).

### Demo Walkthrough

<!-- Replace with your recorded GIF at docs/demo.gif -->
> *Drop a screen recording at `docs/demo.gif` and embed it here: `![Delivery CRM Demo](docs/demo.gif)`*

### Demo Seed Accounts (`backend/supabase/seed.sql`)

| Role | Email | Scope |
| :--- | :--- | :--- |
| **Admin** | `admin@deliverycrm.in` | Full business operations, collections, merchants, staff, settings |
| **Manager** | `manager@deliverycrm.in` | Team-scoped deliveries, agents, customers, hub scan, chat |
| **Agent (Rider)** | `agent@deliverycrm.in` | Mobile rider card view, assigned deliveries, status updates, chat |
| **SuperAdmin** | Configured via Supabase Auth | Platform-wide business onboarding, suspension, admin password reset |

*Passwords for seeded accounts are provisioned via `DEMO_USER_PASSWORD` when running `npm run sync-auth-users -- --demo` in `backend/`.*

---

## Project Metrics

| Metric | Value | Details |
| :--- | :--- | :--- |
| **Automated Checks** | **169 passing** | **154** backend assertions (5 suites) + **15** frontend Vitest tests (4 suites) |
| **Linter** | **0 errors** | `oxlint` across **124** files with **114** rules |
| **REST API Endpoints** | **75+ endpoints** | **75** route handlers across **14** route modules (+ `/api/health` & `/`) |
| **Database Schema** | **11 migrations, 14 tables** | PostgreSQL 15+ on Supabase with composite tenant foreign keys & RLS |
| **RBAC Roles** | **4 roles** | `SuperAdmin`, `Admin`, `Manager` (team-scoped), `Agent` (rider-scoped) |
| **Languages Supported** | **3 languages** | English (`en`), Tamil (`ta`), Hindi (`hi`) for Voice/TTS & AI chat translation |
| **Frontend Architecture** | **24 pages, 26 UI components** | Code-split via `React.lazy`, built with Vite 8 in **3.45s** |

---

## System Architecture

```mermaid
flowchart LR
  subgraph Client["Frontend (Vercel · React 19 + Vite 8 + PWA)"]
    UI["24 Lazy-Loaded Pages\n(Dashboard, Rider Mobile, Hub Scan, Chat)"]
    RQ["TanStack Query v5 + Axios"]
    SC["Socket.IO Client"]
    SW["Service Worker (sw.js)\nWeb Push + Installable PWA"]
  end

  subgraph Server["Backend (Render · Node.js + Express 5)"]
    API["75+ REST Endpoints\n(JWT Auth, RBAC, Tenant Isolation)"]
    IO["Socket.IO Server\n(Presence, Rooms, Live Tracking)"]
    AI["Gemini AI Assistant\n(Role-Aware Tools + Agree/Cancel Confirm)"]
    TTS["ElevenLabs TTS + Auto-Translation\n(en / ta / hi)"]
    WP["Web Push (VAPID)"]
  end

  subgraph Data["Supabase (PostgreSQL 15+ & Auth)"]
    DB[("14 Multi-Tenant Tables\n11 SQL Migrations + RLS")]
    AUTH["Supabase Auth\n(Login, Forgot/Reset Password)"]
  end

  UI --> RQ --> API
  UI --> SC <--> IO
  SW <--> WP
  API --> DB
  API --> AUTH
  API --> AI
  AI --> TTS
  IO --> DB
```

---

## Database ER Diagram

```mermaid
erDiagram
  organizations ||--o{ teams : "has hubs/teams"
  organizations ||--o{ profiles : "employs"
  organizations ||--o{ customers : "serves"
  organizations ||--o{ agents : "manages"
  organizations ||--o{ merchants : "onboards"
  organizations ||--o{ deliveries : "fulfills"

  teams ||--o{ team_managers : "managed by"
  profiles ||--o{ team_managers : "manages"
  profiles ||--o| agents : "links login"

  merchants ||--o{ api_keys : "authenticates with"
  merchants ||--o{ deliveries : "originates"
  customers ||--o{ deliveries : "receives"
  agents ||--o{ deliveries : "assigned to"
  teams ||--o{ deliveries : "routed through"

  deliveries ||--o{ collections : "COD settlement"
  agents ||--o{ collections : "collects"
  deliveries ||--o{ conversations : "delivery chat"
  conversations ||--o{ chat_messages : "contains"

  profiles ||--o{ notifications : "receives"
  profiles ||--o{ push_subscriptions : "subscribes"
```

---

## Key Features

- **Multi-Tenant RBAC & Platform Console:** Strict `organization_id` isolation enforced server-side (`rejectTenantFields`, composite FKs, RLS lock-down). SuperAdmin console to onboard, suspend, or reset passwords for tenant Admins.
- **Full Courier & Hub Workflow:** Order creation, Hub Inbound Scan (`/hub-scan`), printable barcode shipping labels, bulk agent assignment, Proof of Delivery modal, COD collections tracking, and live delivery status transitions.
- **Merchant Integration API & FreshKart Demo Shop:** API-key authenticated external order ingestion (`POST /api/integrations/orders`), order status polling, and an internal demo e-commerce storefront (`/demo-shop`).
- **Real-Time Chat & Public Tracking:** Socket.IO staff direct/delivery chat with online presence, read receipts, and a token-gated public tracking + customer support chat (`/track/:trackingToken`).
- **PWA & Web Push Notifications:** Installable Progressive Web App with VAPID push notifications when deliveries are assigned to riders.
- **Role-Aware AI Assistant & Voice:** Gemini function-calling assistant with Agree/Cancel confirmation gates for mutating actions, browser mic voice input, ElevenLabs TTS playback, and automatic translation into each agent's preferred language (`en`, `ta`, `hi`).

---

## Repository Structure

```text
delivery-crm/
├── .github/workflows/ci.yml   # GitHub Actions CI (backend tests + frontend lint/test/build)
├── backend/
│   ├── scripts/               # Auth user sync & merchant integration test scripts
│   ├── src/
│   │   ├── config/            # Environment & Supabase client
│   │   ├── constants/         # Supported languages (en, ta, hi)
│   │   ├── controllers/       # 14 Express controllers
│   │   ├── middlewares/       # JWT auth, RBAC, tenant isolation, API key auth, validation
│   │   ├── realtime/          # Socket.IO server & /track namespace
│   │   ├── routes/            # 14 modular route files
│   │   ├── services/          # Business logic, Gemini AI, ElevenLabs TTS, Web Push
│   │   ├── utils/             # Access control, pagination, sanitization, ID generators
│   │   └── validators/        # Request payload validators
│   ├── supabase/
│   │   ├── migrations/        # 11 idempotent SQL migrations
│   │   └── seed.sql           # Sample seed data
│   └── tests/                 # 5 backend test suites (154 assertions)
├── frontend/
│   ├── public/                # PWA manifest, service worker (sw.js), shop & login assets
│   └── src/
│       ├── components/        # 26 common UI components + delivery-specific modals/cards
│       ├── context/           # Auth, Customer, Delivery, and PWA Install contexts
│       ├── hooks/queries/     # TanStack React Query hooks
│       ├── layouts/           # Collapsible Sidebar, Header with notifications & AI toggle
│       ├── pages/             # 24 lazy-loaded pages (incl. Rider Mobile, HubScan, DemoShop)
│       ├── services/          # Typed Axios API clients & mock fallback
│       └── test/              # 4 Vitest test suites (15 tests)
└── docs/
    └── multi-tenancy-prompt.md
```

---

## Local Setup & Testing

### Backend

```bash
cd backend
npm install
cp .env.example .env   # Configure SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, JWT_SECRET, etc.
npm test               # Runs all 5 backend test suites (154 assertions)
npm run dev            # Starts Express + Socket.IO server on port 5000
```

### Frontend

```bash
cd frontend
npm install
npm run lint           # Runs oxlint across 124 files
npm test               # Runs Vitest suite (15 tests)
npm run build          # TypeScript check + Vite production build
npm run dev            # Starts Vite dev server on port 5173
```
