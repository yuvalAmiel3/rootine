# Rootine

Rootine is a plant-care app. Photograph a plant, learn what it is and how it's doing, and get care reminders that fit your plant and your home.

## Screenshots

Phone width, signed in as the demo account.

| Loading | Home | Plant | Add a plant |
| --- | --- | --- | --- |
| <img src="screenshots/loading.png" alt="The loading screen: a scan line sweeping over a sprout" width="200"> | <img src="screenshots/home.jpg" alt="Home: plant grid, search and room chips" width="200"> | <img src="screenshots/plant.jpg" alt="A plant page with its photo, species, name and room" width="200"> | <img src="screenshots/add-plant.png" alt="The add-plant form" width="200"> |

## Features

Status: **Done**, **In progress**, **Planned**.

### Done

- **Accounts.** Email and password sign-up and login, server-side sessions, and a one-click demo login.
- **Plants and rooms.** Add plants, edit a plant's nickname and room, delete plants, organize them into rooms, search by name or species, filter by room, and see how many plants each room holds. A summary line shows your totals.
- **Demo account.** A ready-made account with six sample plants in three rooms, each with a photo.

### In progress

- **Interface polish.** Smoother editing on the plant page, loading screen and visual details.

### Planned

- **Photo uploads**, stored in S3 with presigned URLs.
- **Identify a plant from a photo.** Gemini vision with structured output, plus Pl@ntNet as a dedicated classifier for a real confidence score. Low confidence and blurry photos are handled clearly, and a manual fallback ("Not right?") is always there.
- **Health check from a photo.** Spot common problems and suggest what to do.
- **Soil-check reminders instead of fixed watering schedules.** The app asks you to check the soil and you answer _watered_, _still moist_ or _snooze_. The interval starts from the species' range, then learns per plant from your answers. It always shows a range and where it comes from.
- **Care info grounded in trusted sources.** Retrieval over horticultural extension guides, with citations.
- **Ask Rootine.** An assistant that can use tools: your plants, their history and care info.
- **Photo timeline per plant.** AI insights from comparing photos over time (for example new growth or yellowing), and a guide for taking comparable photos.
- **Installable PWA with reminders.**
- **Evaluation.** A labeled photo set to measure identification accuracy and compare providers.

## Tech stack

- **Monorepo:** pnpm workspaces (`apps/api`, `apps/web`, `packages/shared`)
- **API:** NestJS, PostgreSQL with Prisma
- **Web:** React with Vite, TanStack Query, Tailwind CSS and shadcn/ui
- **Shared:** Zod schemas used by both the API and the web app
- **Testing:** Vitest (web), Jest, and end-to-end tests against a real PostgreSQL with Testcontainers
- **CI:** GitHub Actions (lint, typecheck, tests, build, e2e)
- **Planned:** AWS deployment, S3, Redis when needed (rate limits for AI calls), a background worker for AI jobs

## Architecture

What exists today is drawn with solid lines. Planned parts are dashed.

```mermaid
flowchart LR
  subgraph Browser
    Web["React app<br/>Vite · TanStack Query"]
  end

  subgraph Monorepo["Shared"]
    Shared["packages/shared<br/>Zod schemas and types"]
  end

  Web -- "/api (session cookie)" --> API["NestJS API<br/>auth · rooms · plants"]
  API --> DB[("PostgreSQL<br/>users · sessions · rooms · plants")]
  Shared -. "same contract" .-> Web
  Shared -. "same contract" .-> API

  API -. planned .-> Worker["Background worker<br/>AI jobs"]
  Worker -. planned .-> LLM["Gemini · Pl@ntNet"]
  API -. planned .-> S3[("S3<br/>photos")]
  API -. planned .-> Redis[("Redis<br/>AI rate limits")]

  classDef planned stroke-dasharray: 5 5,color:#666;
  class Worker,LLM,S3,Redis planned;
```

## Key engineering decisions

- **Server sessions instead of JWT.** A session can be ended on the server at any moment, and the database stores only a hash of the session id, so a database leak doesn't hand out usable sessions.
- **Ownership checks answer 404, not 403.** Asking for someone else's plant looks the same as asking for one that doesn't exist, so ids can't be probed.
- **One Zod contract shared by API and web.** Both sides validate the same rules and a contract change fails at build time, not as a runtime surprise.
- **Unique constraints instead of check-then-insert.** Duplicate emails and room names are rejected by the database, which stays correct when two requests race.
- **Server-side filtering and search.** The API filters by room and text, so the browser only receives the plants it shows. The list is capped and the web app keeps the previous results on screen while a new filter loads.
- **Cache invalidation after writes.** After a change, the plant lists and room counts are refreshed together, and a deleted plant's own cache entry is removed instead of refetched, so the page never flashes "not found".
- **Soil checks instead of watering schedules.** Fixed schedules ignore light, pot and season, so the app asks you to check the soil and learns the right interval for each plant from your answers.

## Running locally

See the [README](../README.md) for setup, environment variables and the check commands.

## Photo credits

The demo plant photos come from Wikimedia Commons under CC0, CC BY and CC BY-SA licenses. See [CREDITS.md](../apps/web/public/demo/CREDITS.md) for authors and sources.
