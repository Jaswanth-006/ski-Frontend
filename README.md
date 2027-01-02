# ski-frontend

Web dashboard for Ski — React 18 + TypeScript + Vite. The operations cockpit for the
owner and office staff. See the PRDs in the parent `IOC/` workspace: `00-MAIN-PRD`,
`02-FRONTEND-PRD`, `04-IMPLEMENTATION-PLAN`.

> **Status:** in use. Live setup, updates and backups are in the backend's `DEPLOYMENT.md`.

## Requirements
- Node 22

## Setup
```bash
npm install
cp .env.example .env
```

## Run
```bash
npm run dev       # http://localhost:5173
```

## Quality gates (same as CI)
```bash
npm run lint        # eslint
npm run typecheck   # tsc -b
npm test            # vitest
npm run build       # tsc -b && vite build
```

## CI/CD
`.github/workflows/ci.yml` runs on every push/PR to `main`:
`quality` (lint, typecheck, test, build → uploads `web-dist`) → `deploy-dev` (on `main`).

**Deploy:** the `deploy-dev` job posts to a deploy hook. Set the `DEV_DEPLOY_HOOK` repo
secret (e.g. a static-host/CDN deploy hook) under Settings → Secrets → Actions, and a `dev`
GitHub Environment. Until it's set, the step is a green no-op so `main` stays green.

## Layout
```
src/
  app/             # router
  auth/            # login state, RoleGuard
  api/generated/   # client made by `npm run gen:api` from openapi.yaml; never edit by hand
  components/ui/   # button, card, input, modal, select
  components/app/  # AppShell, DataTable, Money, StatusPill, ...
  features/        # one folder per page
  test/            # setup, and serve() to fake the API in tests
```

After an API change, copy the backend's `openapi.yaml` here and run `npm run gen:api`.
