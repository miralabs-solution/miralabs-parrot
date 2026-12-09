# miralabs-parrot (Parrot Studio)

**Parrot Studio** is a plug-and-play **Mock API Studio** built with **Next.js (App Router)**, **Clean Architecture**, and **TDD (Vitest)**.

## Architecture

Next.js acts strictly as a **Thin Delivery Layer**. All business logic lives inside `src/core/` with zero coupling to Next.js, React, or database drivers.

```text
src/
├── core/
│   ├── domain/          # Pure entities, value objects, validators, domain errors
│   ├── ports/           # Plug-and-play interfaces (StoragePort, PathMatcherPort, TemplateEnginePort)
│   └── use-cases/       # Application business logic depending only on domain + ports
├── infrastructure/
│   ├── adapters/        # Swappable implementations (InMemory, LibSQL/Drizzle, PathMatcher, TemplateEngine)
│   └── container.ts     # Composition root / DI container
└── app/                 # Next.js App Router (Thin Delivery Layer: Mock Runtime, Admin API, Studio UI)
tests/
├── architecture/        # Architectural fitness & boundary tests
└── contracts/           # Shared contract test suites for swappable adapters
```

### Dependency Rule
- `src/core/` **never** imports from `next`, `react`, `drizzle-orm`, `@libsql/client`, `src/infrastructure/`, or `src/app/`.
- This boundary is enforced automatically by [`tests/architecture/scaffold.test.ts`](tests/architecture/scaffold.test.ts).

## Development Commands

```bash
pnpm dev            # Start Next.js dev server
pnpm test           # Run Vitest test suite once
pnpm test:watch     # Run Vitest in watch mode (TDD loop)
pnpm test:coverage  # Run Vitest with v8 coverage report
pnpm typecheck      # TypeScript strict type-checking
pnpm lint           # ESLint
pnpm build          # Production Next.js build
```

## Roadmap (MVP v0.1)

1. **Ticket #1** — Project Scaffold, Clean Architecture & Vitest Harness
2. **Ticket #2** — Core Domain Entities & Plug-and-Play Ports
3. **Ticket #3** — Path Matcher & Dynamic Template/Faker Engine (`th`/`en`)
4. **Ticket #4** — In-Memory Storage Adapter & Core Use Cases
5. **Ticket #5** — LibSQL/SQLite Storage Adapter (Drizzle) & DI Container + Contract Tests
6. **Ticket #6** — Next.js Thin Layer Mock Runtime (`/m/:projectSlug/...`) & Admin API
7. **Ticket #7** — Parrot Studio Dashboard UI (Endpoints, Scenarios, Live Inspector, Try It, cURL, Export/Import)

## Deploy to Vercel + Turso

1. Import `miralabs-solution/miralabs-parrot` on [vercel.com/new](https://vercel.com/new).
2. Add the following Environment Variables in Vercel Project Settings (recommended for persistent storage across serverless invocations):
   ```env
   STORAGE_DRIVER=libsql
   DATABASE_URL=libsql://<your-db-name>.turso.io
   DATABASE_AUTH_TOKEN=<your-turso-auth-token>
   ```
3. Deploy — tables (`projects`, `endpoints`, `scenarios`, `request_logs`) are bootstrapped automatically on first request.

