# Neon setup

OwnerPing uses three Neon services: **Postgres** (the database), **S3-compatible
object storage** (the private `userprofile` bucket, used for photos and sticker
downloads) and the Neon config/functions files at the repo root (`neon.ts`,
`hello.ts`).

> **Never put real values in this file or anywhere else in the repository.**
> The repository is public. Real connection strings, passwords and access keys
> belong only in your local `.env` (git-ignored) and in the Vercel project's
> environment variables. An earlier version of this file contained real
> credentials; see [SECURITY_AUDIT.md](SECURITY_AUDIT.md) (S-15) for what has to
> be rotated.

## 1. Project

- Region: `ap-southeast-1` (Singapore).
- Branches: `production` (live data) plus any development branches you create.
- Find the project id, endpoint and connection strings in the Neon console
  (**Dashboard → Connect**). Don't copy them into docs or commit messages.

## 2. Dependencies

Already in `package.json`: `@neon/config`, `@aws-sdk/client-s3`,
`@aws-sdk/s3-request-presigner`. The Neon CLI is optional:

```bash
npm i -g neon@latest
```

## 3. Environment variables

Names only; get each value from the Neon console. The full list of variables
the app reads is in [DEVELOPMENT_GUIDE.md](DEVELOPMENT_GUIDE.md#environment-variables)
and [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md).

```env
# Postgres (Neon). Pooled connection string, with sslmode=require.
DATABASE_URL="postgresql://<role>:<password>@<pooled-host>/<database>?sslmode=require"

# Neon S3-compatible storage (all four are needed; without them uploads are off)
AWS_ENDPOINT_URL_S3="<storage endpoint from the Neon console>"
AWS_ACCESS_KEY_ID="<access key id>"
AWS_SECRET_ACCESS_KEY="<secret access key>"
AWS_REGION="ap-southeast-1"
```

`NEON_AUTH_URL` / `NEON_JWKS_URL` appeared in an earlier draft of this file. The
app does not read them: sign-in uses Better Auth with Google (see
[ARCHITECTURE.md](ARCHITECTURE.md)).

## 4. Config files at the repo root

- `neon.ts`: declares the private `userprofile` bucket (the bucket
  `lib/storage/s3.ts` uses) and a sample function.
- `hello.ts`: the sample function (`"Hello from Neon Functions"`). Nothing in the
  app calls it.

## 5. CLI (optional)

```bash
neon login                 # opens a browser
neon link --project-id <your-project-id> --branch <branch> -y
```

## 6. Migrations

- **Local / test databases:** `pnpm db:migrate` (development) or the PGlite
  setup in [DEVELOPMENT_GUIDE.md](DEVELOPMENT_GUIDE.md#running-the-db-suites-without-docker).
- **Production:** Vercel does **not** run migrations. Apply them with
  `prisma migrate deploy` against the production branch, from a shell whose
  `DATABASE_URL` you have checked points at production, before or together with
  the push that needs them. Check first with `prisma migrate status`. The full
  procedure is in [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md#database-migrations).
- **Never** run `prisma db push`, `prisma migrate dev`, `prisma migrate reset`
  or the seed script against production: they can drop or overwrite data.
