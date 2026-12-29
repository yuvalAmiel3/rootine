# Deploying Rootine to AWS

Rootine runs on AWS in `eu-central-1` (Frankfurt) with a Neon Postgres database. The goal is a
near-zero monthly cost: every piece below is serverless or has a free allowance.

```
browser ──► CloudFront ──┬─ default   ──► S3 bucket (private, the web build)
                         ├─ /photos/* ──► S3 bucket (private, plant photos)
                         └─ /api/*    ──► Lambda Function URL (the NestJS API) ──► Neon Postgres
```

- **Web:** the Vite build in a private S3 bucket. CloudFront reads it through an Origin Access
  Control; the bucket itself is not public. A small CloudFront Function maps paths without a file
  extension (`/plants/new`) to `/index.html`, so deep links and reloads work. Lambda@Edge is not
  used (it is not available for new accounts on the Free plan).
- **API:** one Lambda function (`nodejs24.x`, arm64, 1024 MB) running the NestJS app through
  `@codegenie/serverless-express`. The entry point is `apps/api/src/lambda.ts`.
- **Same origin:** the site and the API share one CloudFront domain, so the session cookie is a
  first-party cookie and no CORS setup is needed.
- **Origin secret:** the Function URL is public, so CloudFront adds a secret header
  (`x-origin-verify`) to every `/api/*` request and the function answers 403 to anything without
  it. The secret lives in SSM (`/rootine/prod/ORIGIN_SECRET`).
- **Secrets:** SecureString parameters under `/rootine/prod/` in SSM Parameter Store:
  `DATABASE_URL` (pooled), `DATABASE_URL_DIRECT` (for migrations), `ORIGIN_SECRET` and
  `GEMINI_API_KEY`. They are copied into the function's environment variables when the function is
  configured; the function does not call SSM at run time. Never print them or commit them.

## Account limits to know about

- **Free plan:** $120 in credits for 183 days. After it ends the account must be upgraded to a
  paid plan within 90 days. A paid plan can have a monthly spend limit (from $20).
- **Lambda concurrency** is capped at 10 in this region on a new account, and reserved
  concurrency is not available. Each instance uses one database connection (`DB_POOL_MAX=1`), so
  the database sees at most 10.
- **Code size:** 50 MB zipped, 250 MB unzipped. The package is about 3 MB zipped (28 MB unzipped).
- **Gemini:** the free tier only. When its quota runs out, identification answers 503 and the form
  keeps working.

## Performance (measured)

Measured from a laptop in Europe straight against the Function URL, before CloudFront.

| Case | Result |
|---|---|
| Cold start, `GET /health` as the first request | 1.3–2.1 s (Init 0.6–1.1 s + first request 0.4–0.7 s) |
| Cold, password login as the very first request | 2.2–2.7 s |
| Warm request, network excluded | about 10 ms of server time |
| Warm password login | about 450 ms (argon2) |
| Peak memory | 175–247 MB |

**After an idle period.** One authenticated request that reads the database (`GET /api/plants`),
sent after each gap with no other traffic, straight against the Function URL:

| Idle gap | Status | Time | Note |
|---|---|---|---|
| 3 min | 200 | 0.41 s | database awake |
| 6 min | 200 | 1.04 s | past Neon's 5-minute suspend: the database resumed |
| 10 min | 200 | 1.42 s | database resumed again |
| 15 min | 200 | 0.48 s | new function instance, database awake |

No server errors. Gaps of 30 minutes and longer, where the function instance is gone and the
database is suspended at the same time (the first visit after a night), are not measured yet. Expect
the cold start of the function plus the database resume, roughly 2–3 s, and measure it after a night
without traffic.

**Accepted trade-off: cold login.** Logging in as the very first request to a cold instance takes
2.2–2.7 s, above the 1.5 s target. It is accepted because the web app asks `/api/auth/me` when the
page loads, which starts the instance before anyone has typed credentials.

**No warm-up ping.** A scheduled request would keep the function warm, but it would also keep the
Neon database awake, which defeats scale-to-zero. Instead the first visit after a quiet period
pays one cold start of the function and one resume of the database.

## Plant photos

- **Storage:** a second private bucket, `rootine-photos-<account-id>` (Block Public Access on,
  encrypted with SSE-S3). Only CloudFront can read it: an Origin Access Control and a bucket policy
  that allows `GetObject` on `photos/*` for this one distribution. `/photos/*` is a CloudFront
  behavior on that origin (cache policy CachingOptimized, the SecurityHeaders response policy).
- **Upload:** `POST /api/photo-uploads` hands out a presigned POST (valid 5 minutes) for one key,
  `pending/<userId>/<uploadId>.jpg`. S3 itself enforces the key, `image/jpeg` and 1 MB. The browser
  sends the file straight to S3; the bucket's CORS rule allows POST from the site's origin only.
- **Attach:** saving a plant with `photoUpload`, or `POST /api/plants/:id/photos`, makes the API
  check that the upload was issued to that user and is unused, that the stored bytes are really a JPEG,
  and then copy it to `photos/<userId>/<photoId>.jpg`. Only the key is stored (table
  `plant_photos`); the API builds the URL, so a new domain changes no data (`PHOTOS_BASE_URL`).
- **Clean-up:** a lifecycle rule deletes `pending/` objects after a day, so an upload that is never
  attached disappears by itself. Deleting a photo or a plant deletes its files.
- **Who can see a photo:** anyone who has the exact link; there is no login on `/photos/*`. The link
  contains two random UUIDs, there is no listing, and only the owner is ever shown it. Photos are
  cached for an hour, so a deleted photo can stay visible at that link for up to an hour.
- **Limits:** 20 uploads per user per day; for the shared demo account 3 per session per day and 30
  for all demo sessions together; 100 photos per plant. The Lambda role has an inline policy
  (`photos-bucket`) for the two prefixes of this bucket and nothing else.
- **Local development:** without `PHOTOS_BUCKET` the API stores photos in `apps/api/.photos/` and
  serves them from `/api/dev-photos`, so no AWS account or Docker is needed.

## Nightly demo reset

The demo account is shared and public, so it is put back to its starting point every night. An
EventBridge Scheduler schedule (`rootine-demo-reset`, 03:00 Europe/Berlin) invokes `rootine-api`
directly with the event `{"job":"demo-reset"}`; the handler in `lambda.ts` runs the job and no
HTTP endpoint is involved. It deletes everything the demo user added (plants, rooms, photos and their
files) and seeds the 3 rooms and 6 plants again, in one transaction. Only the demo user is touched,
and demo sessions stay valid. The schedule uses its own role (`rootine-demo-reset-scheduler`) that
may only invoke this function. The result is in the function's log as a `job-done` line. To run it
by hand:

```
aws lambda invoke --function-name rootine-api --cli-binary-format raw-in-base64-out \
  --payload '{"job":"demo-reset"}' out.json
```

## Purge of unlinked analyses

A scan is saved when a photo is analysed and linked to the plant's photo only if the plant is added.
A scan that never is gets deleted after 7 days (`analyses` rows with no photo; a linked analysis is
never touched). On a server a daily `@Cron` does it. Lambda has no process to keep a timer in, so
the same work is the job `analysis-purge` in `lambda.ts`; it needs a schedule like the demo reset
has: an EventBridge Scheduler schedule (daily, for example 04:00 Europe/Berlin) that invokes
`rootine-api` with the event `{"job":"analysis-purge"}`, using a role that may only invoke this function
(the demo reset's role can be reused). The result, the number of rows deleted, is in the function's
log as a `job-done` line. The nightly demo reset also clears the demo user's unlinked scans. To run it
by hand:

```
aws lambda invoke --function-name rootine-api --cli-binary-format raw-in-base64-out \
  --payload '{"job":"analysis-purge"}' out.json
```

## Known weaknesses

- **Orphaned photo files:** if the API dies between copying a photo to `photos/` and committing the
  transaction, the copy stays behind (the same happens if deleting a file fails after its plant or
  photo was deleted; that failure is only logged). The lifecycle rule covers `pending/` only, so such
  a file stays. It is rare, costs next to nothing and is not linked from anywhere, so it is accepted
  for now. A possible fix later: a nightly sweep that deletes objects in `photos/` that have no row
  in `plant_photos` and are older than a day.

- **Login rate limit:** the limiter counts in memory, per Lambda instance, so it is weaker than on
  a single server: attempts that land on different instances do not add up. The fix is a
  Postgres-backed limiter (the identification quota already works that way).
- **Client IP:** `TRUST_PROXY_HOPS` is 1. With 2, a visitor could dodge the limiter by sending a
  forged `X-Forwarded-For` header, so 1 is the safe value. The limiter's counters still did not
  behave like one counter per visitor behind CloudFront (the remaining-attempts header jumped
  between values on identical requests), because requests reach different instances or arrive
  from different CloudFront addresses. What the app sees as `req.ip` has not been logged yet; do
  that when moving the limiter to Postgres.

## Resources

All names are in `eu-central-1` unless noted. `<account-id>` is the AWS account number.

| Resource | Name |
|---|---|
| S3 bucket (web build, private) | `rootine-web-<account-id>` |
| S3 bucket (plant photos, private) | `rootine-photos-<account-id>`; lifecycle: `pending/` expires after 1 day |
| CloudFront distribution | one distribution, three origins (both buckets through an Origin Access Control, and the Function URL), `PriceClass_100` |
| CloudFront Function | `rootine-spa-rewrite` (viewer request, web behavior only) |
| Lambda function | `rootine-api` (role `rootine-api-lambda`, log group `/aws/lambda/rootine-api`, 14 days retention) |
| EventBridge Scheduler | schedule `rootine-demo-reset` (role `rootine-demo-reset-scheduler`) |
| SSM parameters | `/rootine/prod/DATABASE_URL`, `DATABASE_URL_DIRECT`, `ORIGIN_SECRET`, `GEMINI_API_KEY` |

## Automatic deploy (GitHub Actions)

Every merge to `main` runs `.github/workflows/deploy.yml`: it migrates the database, updates the
Lambda, uploads the web build to S3, invalidates CloudFront and smoke-tests the site. It can also be
started by hand (Actions, Deploy, Run workflow) with an older commit, which is the way to roll back.

No AWS keys are stored in GitHub. The job asks GitHub for a short-lived OIDC token and exchanges it
for the role `rootine-github-deploy`:

- The job runs in the GitHub Environment `production`, and the repository variable
  `AWS_ROLE_ARN` of that environment holds the role's ARN.
- The role's trust policy requires the token's audience to be `sts.amazonaws.com` and its `sub`
  claim to be exactly the one of that environment. **GitHub now writes the numeric account and
  repository IDs into `sub`**, not just the names:
  `repo:<owner>@<owner-id>/<repo>@<repo-id>:environment:production`. A trust policy written with
  names only (`repo:<owner>/<repo>:environment:production`) is refused with "Not authorized to
  perform sts:AssumeRoleWithWebIdentity", the same message AWS gives for a wrong role ARN. The IDs
  are not secrets. If the repository is deleted and recreated, its ID changes and the trust policy
  must be updated.
- The role may only update the `rootine-api` function's code, list and write the web bucket (no
  delete), create invalidations on the distribution, and read the `DATABASE_URL_DIRECT` parameter.
  It cannot change the function's environment variables: those stay a manual step.

To see what GitHub sends when the role cannot be assumed, add a step before the AWS login that
decodes the token's payload and prints `sub` and `aud` (never the token itself), run the
workflow, and compare them with the trust policy. Remove the step afterwards.

## Releasing

1. Migrate the database with the direct (unpooled) URL, never the pooled one:
   `prisma migrate deploy --config prisma7.config.ts` with `DATABASE_URL` set from
   `/rootine/prod/DATABASE_URL_DIRECT`. Seed with `node dist/src/seed.js` (idempotent).
2. API: `pnpm --filter @rootine/api run build:lambda`, zip `apps/api/dist-lambda` without the
   `.map` file, then `aws lambda update-function-code`.
3. Web: `pnpm --filter @rootine/web run build`, then sync `apps/web/dist` to the bucket: the
   hashed files under `assets/` with `Cache-Control: public, max-age=31536000, immutable`, and the
   rest with `no-cache`.
4. `aws lambda update-function-configuration --environment` **replaces all variables**: always send
   the complete set.

## Environment variables of the function

`DATABASE_URL`, `ORIGIN_SECRET`, `GEMINI_API_KEY`, `PHOTOS_BUCKET`, `APP_ORIGIN` (the CloudFront domain, used for
the CSRF origin check), `TRUST_PROXY_HOPS`, `DB_POOL_MAX=1`, `DEMO_LOGIN_ENABLED`,
`NODE_ENV=production`. See `apps/api/.env.example` for the optional limits.
