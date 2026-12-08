# Rootine

A plant-care web app. Learning/portfolio project.

## Tech stack

- **API:** NestJS, Prisma 7, PostgreSQL (`apps/api`)
- **Web:** React, Vite (`apps/web`)
- **Shared:** Zod schemas and types (`packages/shared`)
- **Tooling:** pnpm workspaces, oxlint, Prettier, Jest + Testcontainers

## Run locally

Requires Node 24 and pnpm (see `.nvmrc` and `packageManager` in `package.json`) and Docker.

```sh
pnpm install
pnpm --filter @rootine/api run generate   # generate the Prisma client (needed after a fresh clone)
cp apps/api/.env.example apps/api/.env
docker compose up -d                      # PostgreSQL
pnpm --filter @rootine/api run start:dev  # API
pnpm --filter @rootine/web run dev        # Web
```

## Checks

```sh
pnpm lint
pnpm typecheck
pnpm --filter @rootine/api run test:e2e   # needs Docker
```
