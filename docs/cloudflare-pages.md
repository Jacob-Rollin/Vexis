# Deploy `apps/web` to Cloudflare (Workers Builds + static assets)

Jacob’s live Cloudflare project is **Workers Builds** script **`vexis`** (dashboard path `workers/services/view/vexis`). A **Hello World** site means the starter Worker is still live and static assets from `apps/web/out` were never uploaded.

Repo config: `apps/web/wrangler.toml` — `name = "vexis"`, `[assets] directory = "./out"` (assets-only; **no** OpenNext).  
Next: `apps/web/next.config.ts` has `output: "export"` → build writes **`apps/web/out`**.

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
NEXT_PUBLIC_APPWRITE_ENDPOINT=https://nyc.cloud.appwrite.io/v1
NEXT_PUBLIC_APPWRITE_PROJECT_ID=6b0cc6c7002339fafca8
NEXT_PUBLIC_APPWRITE_DATABASE_ID=vexis
```

Do **not** set `APPWRITE_API_KEY` on Cloudflare.

`--filter @retro-gaming/web...` installs web + `@retro-gaming/shared` only — **Electron is skipped**.

---

## Why deploy failed / Hello World

1. **Hello World:** Deploy was `echo …` (or never uploaded `[assets]`).
2. **OpenNext / `workspace:*`:** Bare `npx wrangler deploy` auto-detected Next.js and tried OpenNext migrate against the pnpm monorepo.
3. **Fix:** Root `apps/web`, Build as above, Deploy **`npx wrangler deploy --config wrangler.toml`**, Retry.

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
