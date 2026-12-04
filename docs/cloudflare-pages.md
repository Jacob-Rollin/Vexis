# Deploy `apps/web` to Cloudflare (Workers Builds + static assets)

Jacob’s live Cloudflare project is **Workers Builds** script **`vexis`** (dashboard path `workers/services/view/vexis`). A **Hello World** site means the starter Worker is still live and static assets from `apps/web/out` were never uploaded.

Repo config: `apps/web/wrangler.toml` — `name = "vexis"`, `main = "worker/index.ts"`, `[assets] directory = "./out"` + `binding = "ASSETS"` (static export **plus** `/api/game-metadata` + `/api/leaderboard`; **no** OpenNext).  
Next: `apps/web/next.config.ts` has `output: "export"` → build writes **`apps/web/out`**.

### Platform secrets (RA / SteamGridDB / Appwrite sync)

Cloudflare **refuses Variables/Secrets on assets-only Workers**. After this `main` Worker is deployed, set **Secret** (not Build env):

| Exact name | Where |
|------------|--------|
| `RA_USERNAME` | Workers & Pages → `vexis` → Settings → Variables and Secrets |
| `RA_API_KEY` | same |
| `STEAMGRIDDB_API_KEY` | same |
| `APPWRITE_API_KEY` | same — server-only; powers D1 leaderboard cron sync |

CLI (from `apps/web`): `npx wrangler secret put <NAME> --config wrangler.toml`.

Do **not** use Workers for Platforms. Do **not** put these in Build variables or `NEXT_PUBLIC_*`. Optional KV binding: `METADATA_CACHE`. Optional D1 binding: `vexis-db` (see store doc `architecture-d1-fallback.md`).

`run_worker_first = ["/api/*"]` is required so browser address-bar navigations to `/api/health` hit the Worker. Without it, Firefox/Chrome send `Sec-Fetch-Mode: navigate` and Cloudflare serves the static Next **Signal lost** 404 while `curl` still returns JSON.

Repo: https://github.com/Jacob-Rollin/vexis

---

## Exact settings to paste (Workers Builds dashboard)

[Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages** → **`vexis`** → **Settings** → **Build**.

| Setting | Paste this |
|---------|------------|
| **Root directory** | `apps/web` |
| **Build command** | `cd ../.. && corepack enable && pnpm install --filter @retro-gaming/web... && pnpm --filter @retro-gaming/web build` |
| **Deploy command** | `npx wrangler deploy --config wrangler.toml` |
| **Preview command** | `npx wrangler preview --config wrangler.toml` |
| **Build watch paths** (optional) | include `apps/web/**`, `packages/shared/**` |

`--config wrangler.toml` is required. It forces the checked-in assets config and **skips** Wrangler auto-config (bare `npx wrangler deploy` detects Next.js, tries OpenNext migrate, then fails on pnpm `workspace:*`).

`apps/web/wrangler.toml` includes `previews = {}` for intentional previews (Root = `apps/web`).

Workers Builds also auto-spawns a root `/` + `npx wrangler preview` trigger on non-main branches that ignores the dashboard Root directory. Repo-root `wrangler.toml` + `.cf-preview-assets/` exist only so that check can pass — **do not** production-deploy from the monorepo root.

Equivalent production upload: `pnpm deploy:cf` (runs `wrangler deploy --config wrangler.toml` from `apps/web`).

**Do not** set Deploy to `echo Deploying static Pages output` — that leaves Hello World.  
**Do not** use bare `npx wrangler deploy` — OpenNext / workspace failure.  
**Do not** use `pages_build_output_dir` — use `[assets]` (already in `apps/web/wrangler.toml`).

### Alternative (root directory = repo `/`)

| Setting | Paste this |
|---------|------------|
| **Root directory** | *(empty / `/`)* |
| **Build command** | `corepack enable && pnpm install --filter @retro-gaming/web... && pnpm --filter @retro-gaming/web build` |
| **Deploy command** | `npx wrangler deploy --config apps/web/wrangler.toml` |

Only if Root is `/`: also change `[assets] directory` in that file to `./apps/web/out`. Prefer **Root = `apps/web`** so `./out` stays correct.

### Environment variables (Production + Preview / Build)

```
NODE_VERSION=20
NEXT_PUBLIC_DATA_BACKEND=convex
NEXT_PUBLIC_CONVEX_URL=https://uncommon-fly-691.convex.cloud
NEXT_PUBLIC_APPWRITE_ENDPOINT=https://nyc.cloud.appwrite.io/v1
NEXT_PUBLIC_APPWRITE_PROJECT_ID=6b0cc6c7002339fafca8
NEXT_PUBLIC_APPWRITE_DATABASE_ID=vexis
```

`NEXT_PUBLIC_DATA_BACKEND` + `NEXT_PUBLIC_CONVEX_URL` are required for the Convex cutover (baked into the static export at **build** time). Keep Appwrite `NEXT_PUBLIC_*` for any leftover client paths until Phases 2–4 finish.

Do **not** set `APPWRITE_API_KEY` or `CONVEX_DEPLOY_KEY` on Cloudflare Build env.

`--filter @retro-gaming/web...` installs web + `@retro-gaming/shared` only — **Electron is skipped**.

---

## Why deploy failed / Hello World

1. **Hello World:** Deploy was `echo …` (or never uploaded `[assets]`).
2. **OpenNext / `workspace:*`:** Bare `npx wrangler deploy` auto-detected Next.js and tried OpenNext migrate against the pnpm monorepo.
3. **Fix:** Root `apps/web`, Build as above, Deploy **`npx wrangler deploy --config wrangler.toml`**, Retry.

### PR branch “Workers Builds: vexis” red while `main` is green

Workers Builds runs **`wrangler deploy` on `main`** and often **`wrangler preview` on other branches**. Preview needs `previews = {}` (already in `apps/web/wrangler.toml` + root stub). If the GitHub check still fails instantly and the dashboard log isn’t reachable from CI agents:

1. Open the Build ID link on the check → copy the failing log line.
2. Confirm Preview command is `npx wrangler preview --config wrangler.toml` (Root = `apps/web`).
3. Or disable unwanted PR previews via Builds API:  
   `PATCH /accounts/{account_id}/builds/workers/{worker_tag}` with `{"previews_enabled": false}`  
   (production `main` deploys stay intact).

Repo-controlled proof of the web app: GitHub Actions workflow **Web / Build static export** (`.github/workflows/web.yml`).

After a good deploy the site shows the **Vexis** companion (sign-in), not Hello World.

---

## After deploy

1. Copy the `*.workers.dev` (or custom) hostname (**no** `https://`).
2. Appwrite → **Auth** → **Settings** → **Platforms** → **Web** → add that hostname (keep `localhost`).

---

## Local check

```bash
corepack enable
pnpm install --filter @retro-gaming/web...
pnpm --filter @retro-gaming/web build
# → apps/web/out
npx --yes serve apps/web/out
```

### Manual upload (Jacob logged into Cloudflare)

```bash
pnpm --filter @retro-gaming/web build
pnpm --filter @retro-gaming/web deploy:cf
# or: cd apps/web && npx wrangler deploy --config wrangler.toml
```
