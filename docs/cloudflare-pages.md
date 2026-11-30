# Deploy `apps/web` to Cloudflare Pages

Jacob connects the Cloudflare account — this repo is prepped for a static export of the Next.js companion. No Cloudflare API tokens are required in the repo.

## Why static export

Phase 2 auth talks to **Appwrite Cloud** from the browser (`NEXT_PUBLIC_APPWRITE_*`). There is no Next.js server API in this dogfood build, so `output: "export"` in `apps/web/next.config.ts` is enough for Pages.

## Cloudflare dashboard (first deploy)

1. [Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Select `Jacob-Rollin/vexis` (after this PR is on `main`, or point at the Phase 2 branch for a preview).
3. Build settings:

| Setting | Value |
|---------|--------|
| Framework preset | None (or Next.js — override commands below) |
| Root directory | `/` (monorepo root) |
| Build command | `corepack enable && pnpm install && pnpm build:web` |
| Build output directory | `apps/web/out` |
| Node version | `20` (or `22`) — set under **Environment variables** → `NODE_VERSION=20` |

4. **Environment variables** (Production + Preview):

```
NEXT_PUBLIC_APPWRITE_ENDPOINT=https://nyc.cloud.appwrite.io/v1
NEXT_PUBLIC_APPWRITE_PROJECT_ID=6b0cc6c7002339fafca8
NEXT_PUBLIC_APPWRITE_DATABASE_ID=vexis
```

Do **not** set `APPWRITE_API_KEY` on Pages.

5. Deploy. Copy the `*.pages.dev` hostname (no `https://`).
6. Appwrite console → **Auth** → **Settings** → **Platforms** → add **Web** with that hostname (and keep `localhost` for local dev).

## Local static preview

```bash
pnpm install
pnpm build:web
# serve apps/web/out with any static server, e.g.:
npx --yes serve apps/web/out
```

## Optional: Wrangler direct upload

`wrangler.toml` at the repo root documents a Pages project name. After a local `pnpm build:web`:

```bash
npx wrangler pages deploy apps/web/out --project-name=vexis-web
```

Requires Jacob’s Cloudflare login (`wrangler login`) — agent does not store tokens.

## Later

If the companion needs Next server routes, switch off `output: "export"` and adopt OpenNext (`@opennextjs/cloudflare`) or `@cloudflare/next-on-pages`. Not required for Phase 2 dogfood.
