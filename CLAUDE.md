# Rootine — working rules for Claude Code

## Project
Plant-care web app. Learning/portfolio project.
pnpm monorepo:
- apps/api — NestJS + Prisma + PostgreSQL
- apps/web — React + Vite
- packages/shared — Zod schemas and shared types
Full plan: docs/plan.md (local only, not in git).

## How we work
- Start every new feature in plan mode. Show the plan and wait for my approval.
- One feature per session. Keep diffs small (~150 lines). If bigger, split it.
- Explain every change: what and why, 2-3 lines per file.
- Never add a dependency without asking me first and explaining why.
- Don't touch files unrelated to the current task.
- Every new endpoint gets an integration test. I decide what is tested; you write it.
- One commit per logical step, conventional messages (feat:, fix:, test:, chore:, docs:, ci:).
- Never commit to main. Always work on a feature branch and open a PR.
- Never commit secrets. Keep .env out of git; update .env.example instead.
- Before finishing: run lint, typecheck and tests, and report the results.
- After finishing: ask me 3 questions about the code you wrote.

## Planning documents
- `docs/plan.md` (product and architecture decisions) and `docs/schema-draft.prisma` (the data model draft) say where the project is going.
- Decisions in `docs/plan.md` are the source of truth.
- If the code and the plan disagree, ask before changing either. Don't edit the planning files unless asked.

## Verify like CI
Local checks must match .github/workflows/ci.yml, or CI fails on things they missed.
- Run the CI steps in CI's order, one at a time, and check each real exit code. Don't judge by piped or grepped output (`| tail`, `| grep` hide failures):
  1. `pnpm install --frozen-lockfile`
  2. `pnpm --filter @rootine/api run generate`
  3. `pnpm --filter @rootine/shared run build`
  4. `pnpm lint`, `pnpm typecheck`, `pnpm test`
  5. `pnpm --filter @rootine/api run build`
  6. e2e (`test:e2e`) runs in CI; locally it needs Docker.
- Never commit or push unless every check before it passed. Don't chain a commit or push after the checks with `;` or on separate lines: join them with `&&`, or read each exit code first. A failing check means fix first, then commit.
- After ANY dependency change (add, remove, upgrade), run `pnpm install --frozen-lockfile` and check that it exits 0 before committing.
- Never ignore "Ignored build scripts: <pkg>". It is a warning after `pnpm add` but an error (ERR_PNPM_IGNORED_BUILDS) in CI. Add the package to `allowBuilds` in pnpm-workspace.yaml (alphabetical order) in the same change, or ask me.
- "The library loads" is not proof that the install works. Verify the install command itself.

## Tech notes
- Prisma 7 with @prisma/adapter-pg.
- Multi-step DB writes use prisma.$transaction.
- LLM calls only through apps/api/src/ai (LlmProvider interface).
- Validate all LLM output with Zod before using it.
- After every `shadcn add` (or init), replace any `import { cn } from "cn"` with `import { cn } from "@/lib/utils"` and remove the `cn` package from apps/web/package.json (cn() is clsx + tailwind-merge in src/lib/utils.ts). The CLI re-adds both each time.

## Commands
- pnpm install / pnpm lint / pnpm typecheck
- docker compose up -d
- pnpm --filter @rootine/api run test:e2e (needs Docker)