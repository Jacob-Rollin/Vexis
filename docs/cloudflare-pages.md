# Deploy `apps/web` to Cloudflare (Workers Builds + static assets)

Jacob’s live Cloudflare project is **Workers Builds** script **`vexis`** (dashboard path `workers/services/view/vexis`), not a classic Pages Git project. New Cloudflare “Pages” flows often create Workers Builds. A **Hello World** site means the Worker still has the starter script and the deploy step never uploaded `apps/web/out`.

Repo config: `apps/web/wrangler.toml` — Worker name `vexis`, `[assets] directory = "./out"`.  
Next: `apps/web/next.config.ts` has `output: "export"` → build writes **`apps/web/out`**.

Repo: https://github.com/Jacob-Rollin/vexis

---

## Exact settings to paste (Workers Builds dashboard)

[Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages** → **`vexis`** → **Settings** → **Build** (or Connect to Git if not linked).

| Setting | Paste this |
|---------|------------|
| **Root directory** | `apps/web` |
| **Build command** | `cd ../.. && corepack enable && pnpm install --filter @retro-gaming/web... && pnpm --filter @retro-gaming/web build` |
| **Deploy command** | `npx wrangler deploy` |
| **Build watch paths** (optional) | include `apps/web/**`, `packages/shared/**` |

**Do not** set Deploy to `echo Deploying static Pages output` (or any echo). That skips asset upload and leaves Hello World.  
**Do not** use `pages_build_output_dir` with Workers Builds — use `[assets]` (already in `apps/web/wrangler.toml`).  
**Do not** run `npx wrangler deploy` at the monorepo root without `-c` / Root directory `apps/web` (workspace detection error).

### Alternative (root directory = repo `/`)

| Setting | Paste this |
|---------|------------|
| **Root directory** | *(empty / `/`)* |
| **Build command** | `corepack enable && pnpm install --filter @retro-gaming/web... && pnpm --filter @retro-gaming/web build` |
| **Deploy command** | `npx wrangler deploy -c apps/web/wrangler.toml` |

If you use this alternative, change `[assets] directory` in `apps/web/wrangler.toml` to `./apps/web/out` **or** keep Root directory = `apps/web` (recommended) so `./out` stays correct.

### Environment variables (Production + Preview)

```
NODE_VERSION=20
NEXT_PUBLIC_APPWRITE_ENDPOINT=https://nyc.cloud.appwrite.io/v1
NEXT_PUBLIC_APPWRITE_PROJECT_ID=6b0cc6c7002339fafca8
NEXT_PUBLIC_APPWRITE_DATABASE_ID=vexis
```

Do **not** set `APPWRITE_API_KEY` on Cloudflare.

`--filter @retro-gaming/web...` installs web + `@retro-gaming/shared` only — **Electron is skipped**.

---

## Why Hello World appeared

1. Workers Builds created a starter Worker (Hello World).
2. Deploy command was `echo …` (or never ran `wrangler deploy` with `[assets]`).
3. Fix: set Deploy to `npx wrangler deploy`, Root `apps/web`, merge this config, **Retry deployment**.

After a good deploy the site should show the **Vexis** companion (sign-in), not Hello World.

---

## After deploy

1. Copy the `*.workers.dev` (or custom) hostname (**no** `https://`).
2. Appwrite → **Auth** → **Settings** → **Platforms** → **Web** → add that hostname (keep `localhost` for local).

---

## Classic Pages (optional)

If you create a separate **Pages** Git project instead of Workers Builds: Framework **None**, Root `apps/web`, Build same as above, **Build output directory** `out`, Deploy **empty**. Prefer fixing the existing **`vexis`** Workers Builds project so the live URL stops serving Hello World.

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
cd apps/web && npx wrangler deploy
```
