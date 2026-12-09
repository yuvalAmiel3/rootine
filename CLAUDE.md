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

## Tech notes
- Prisma 7 with @prisma/adapter-pg.
- Multi-step DB writes use prisma.$transaction.
- LLM calls only through apps/api/src/ai (LlmProvider interface).
- Validate all LLM output with Zod before using it.

## Commands
- pnpm install / pnpm lint / pnpm typecheck
- docker compose up -d
- pnpm --filter @rootine/api run test:e2e (needs Docker)