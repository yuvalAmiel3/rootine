# Rootine

A plant-care web app: photograph a plant, learn what it is and how it's doing, and get care reminders that fit your plant and your home. See the [overview](docs/overview.md) for features, architecture and key decisions.

## Tech stack

- **API:** NestJS, Prisma 7, PostgreSQL (`apps/api`)
- **Web:** React, Vite (`apps/web`)
- **Shared:** Zod schemas and types (`packages/shared`)
- **Tooling:** pnpm workspaces, oxlint, Prettier, Jest + Testcontainers

## Run locally

Requires Node 24 and pnpm (see `.nvmrc` and `packageManager` in `package.json`), plus a PostgreSQL database: Docker for the local one below, or any hosted Postgres (e.g. Neon) by setting `DATABASE_URL` in `apps/api/.env`. Docker is also needed for the e2e tests.

```sh
pnpm install
pnpm --filter @rootine/api run generate   # generate the Prisma client (needed after a fresh clone)
pnpm --filter @rootine/shared run build     # the web app and API import the built shared package (dist)
cp apps/api/.env.example apps/api/.env
docker compose up -d                      # local PostgreSQL (skip if DATABASE_URL points elsewhere)
pnpm --filter @rootine/api exec prisma migrate deploy   # create/update the tables
pnpm --filter @rootine/api run start:dev  # API
pnpm --filter @rootine/web run dev        # Web
```

The API start scripts load `apps/api/.env` (`--env-file`), so the file must exist (the `cp` above); `start:prod` skips a missing file. Variables already set in the environment win over the file. With a hosted database, run the migrations against its direct (not pooled) connection string.

Optional, for the one-click demo login (see [Authentication](#authentication)): build, seed the demo user and set `DEMO_LOGIN_ENABLED=true` in `apps/api/.env`.

```sh
pnpm --filter @rootine/api run build
pnpm --filter @rootine/api run seed       # idempotent, safe to repeat
```

### Secret scanning

CI scans every commit of a pull request with [gitleaks](https://github.com/gitleaks/gitleaks) (rules in `.gitleaks.toml`). To stop a secret before it is committed, install gitleaks once and enable the repo's hook:

```sh
git config core.hooksPath .githooks
```

Without gitleaks installed the hook only prints a warning; CI still scans the commit.

## Checks

```sh
pnpm lint
pnpm typecheck
pnpm test                                  # unit tests; the web tests need no Docker
pnpm --filter @rootine/api run test:e2e   # needs Docker
```

## Web app

`apps/web` is React + Vite with Tailwind CSS v4 and shadcn/ui, English only. Signed out, you get sign in, create an account and a "Try the demo" button. Signed in, there is a bottom nav and these screens:

- **Home:** your plants as a grid, a summary line ("6 plants · 3 rooms"), search, room chips with plant counts, and a "+ New room" chip. The search text and the selected room live in the address (`?room=…&q=…`), so Back keeps them.
- **Plant:** a photo, the species, nickname and room. Edit the nickname and room, or delete the plant (always confirmed).
- **Add a plant:** nickname, species and an optional room; a room can be created right in the form.
- **Profile:** your name and log out. The Check and Ask tabs are placeholders for now.

- **Run:** `pnpm --filter @rootine/shared run build` once (the web app imports the built shared package), start the API, then `pnpm --filter @rootine/web run dev` and open <http://localhost:5173>. The dev server proxies `/api` to the API, see [Local development](#local-development).
- **Routing:** react-router. Plant lists, plants and rooms are fetched through hooks in `src/lib/plants.ts`; after a write, the plant lists and room counts are refreshed together, and a deleted plant's own cache entry is removed instead of refetched.
- **Server state:** TanStack Query. `GET /api/auth/me` runs on load (a 401 means "signed out"); login, register, demo and logout write the result into that query. The cache lives in memory only, and all other cached data is dropped on every sign-in and sign-out.
- **Forms:** react-hook-form with the Zod schemas from `@rootine/shared`, so the browser and the API validate the same rules and show the same messages.
- **Tests:** Vitest, React Testing Library and [MSW](https://mswjs.io) (`pnpm --filter @rootine/web test`). MSW answers the API calls at the network level; a request without a handler fails the test.
- **shadcn/ui:** components live in `src/components/ui` and are ours to edit. After `shadcn add`, fix the `cn` import (see `CLAUDE.md`).

### Service workers

There is no service worker. If one is added later (PWA, offline support), `/api/*` must be **network-only and never cached**: those responses are per user and set the session cookie. MSW's *browser* mode registers a service worker too: start it only in development, never ship its worker file in a production build, and keep `/api` out of any caching worker. The tests use `msw/node` and add no worker.

## Authentication

Email + password with **server-side sessions stored in Postgres**. Out of scope for now: password reset, email verification, Google sign-in (`users.password_hash` is nullable for it).

### Endpoints

| Endpoint                  | What it does                                                              |
| ------------------------- | ------------------------------------------------------------------------- |
| `POST /api/auth/register` | Creates the user and logs them in. `409` if the email is taken.           |
| `POST /api/auth/login`    | Logs in. Rate limited per IP. Generic `401` for any failure.              |
| `POST /api/auth/logout`   | Ends the session and clears the cookie. `204`, repeatable.                |
| `GET /api/auth/me`        | The current user. `401` without a valid session.                          |
| `POST /api/auth/demo`     | One-click login as the demo user. `404` unless `DEMO_LOGIN_ENABLED=true`. |

`/health` stays outside the `/api` prefix.

### How it works

- **Session id:** 32 random bytes in the `rootine_sid` cookie (`httpOnly`, `Secure`, `SameSite=Lax`). The database stores only its SHA-256, so a database leak doesn't leak usable sessions.
- **New id on every login** (against session fixation); the session the request came with ends in the same transaction.
- **Lifetime:** 7 days idle timeout (slides with use) and 30 days absolute maximum. Expired sessions are rejected, deleted when used, and swept hourly (`@nestjs/schedule`).
- **Passwords:** argon2id. Unknown email, wrong password and passwordless accounts fail identically, in about the same time.
- **CSRF:** `SameSite=Lax` plus an `Origin` check. POST, PUT, PATCH and DELETE must carry an `Origin` header equal to `APP_ORIGIN`, otherwise `403`. Scripts and `curl` must send it themselves.
- **Rate limit:** login and demo login, `LOGIN_THROTTLE_LIMIT` attempts per minute per IP (in memory, per process).
- **Guards:** `AuthGuard` is hand-written (no Passport). Use `@UseGuards(AuthGuard)` and `@CurrentUser()`; a module that does so must import `AuthModule`.

### Environment variables (`apps/api/.env`, all optional)

| Variable                | Default                 | Meaning                                                                                                                                                                    |
| ----------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_ORIGIN`            | `http://localhost:5173` | The one browser origin allowed to send state-changing requests.                                                                                                            |
| `SESSION_IDLE_DAYS`     | `7`                     | Idle timeout.                                                                                                                                                              |
| `SESSION_ABSOLUTE_DAYS` | `30`                    | Absolute lifetime.                                                                                                                                                         |
| `TRUST_PROXY_HOPS`      | `1`                     | Reverse proxies in front of the API (nginx = 1). Must match reality: too high lets clients fake their IP and dodge the rate limit. Use `0` if the API is exposed directly. |
| `LOGIN_THROTTLE_LIMIT`  | `5`                     | Login attempts per minute per IP.                                                                                                                                          |
| `DEMO_LOGIN_ENABLED`    | `false`                 | Enables `POST /api/auth/demo`.                                                                                                                                             |

### Local development

The Vite dev server proxies `/api` to the API on port 3000, so the browser only talks to `http://localhost:5173` and the cookie is first-party. The Vite port is fixed (`strictPort`) because it must equal `APP_ORIGIN`; if you change one, change the other, and the proxy target in `apps/web/vite.config.ts` if you change the API's `PORT`. Chrome and Firefox accept `Secure` cookies on `http://localhost`; Safari does not.

### Demo user and production

The demo user (`demo@rootine.app`) has no password, so it can only be entered through `POST /api/auth/demo`. Registration reserves that email, and demo login refuses (`503`) if the demo user is missing or has a password. Everyone who clicks "demo" shares this one account.

For production:

1. Serve the site over **HTTPS**, with the frontend and `/api` on the **same origin** (the proxy forwards `/api` to the API and sets `X-Forwarded-For`). Browsers drop `Secure` cookies on plain HTTP.
2. Set `APP_ORIGIN` to the real public origin, e.g. `https://rootine.example` (no path). If it is left at the dev default, every login, register and logout from the live site fails with `403`.
3. Set `TRUST_PROXY_HOPS` to the number of proxies in front of the API.
4. Run `prisma migrate deploy`, then the seed (`run seed`, safe on every deploy), and set `DEMO_LOGIN_ENABLED=true` for the live demo.
