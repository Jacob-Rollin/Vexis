# Deploy `apps/web` to Cloudflare Pages

**Pages only — not Workers.** Do **not** create a Workers “Hello World” app, and do **not** run `npx wrangler deploy` at the monorepo root. That path serves the default Hello World (or fails pnpm workspace detection) instead of the Next static export.

Repo config: `apps/web/wrangler.toml` sets `pages_build_output_dir = "./out"` (Pages, not Workers).  
Next: `apps/web/next.config.ts` has `output: "export"` → build writes **`apps/web/out`**.

Repo: https://github.com/Jacob-Rollin/vexis

---

## Exact settings to paste (dashboard)

[Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages** → open your **Pages** project (or **Create** → **Pages** → **Connect to Git** → `Jacob-Rollin/vexis`).

If the live URL still shows **Hello World**, the project is almost certainly a **Workers** starter or the build output directory is wrong. Fix: use a **Pages** Git project with the table below, then **Retry deployment**.

### Required build fields (root directory = `apps/web`)

| Setting | Paste this |
|---------|------------|
| **Project name** | `vexis-web` (must match `name` in `apps/web/wrangler.toml` if you use Wrangler deploy) |
| **Production branch** | `main` |
| **Framework preset** | **None** |
| **Root directory** | `apps/web` |
| **Build command** | `cd ../.. && corepack enable && pnpm install --filter @retro-gaming/web... && pnpm --filter @retro-gaming/web build` |
| **Build output directory** | `out` |
| **Deploy command** | *(leave empty)* — Pages uploads `out` automatically. Do **not** set `echo …` or `wrangler deploy`. |

`wrangler.toml` in `apps/web` pins `pages_build_output_dir = "./out"` so Wrangler/`pages deploy` also publish that folder.

### Alternative (root directory = repo `/`)

Only if the dashboard won’t accept `apps/web` as root:

| Setting | Paste this |
|---------|------------|
| **Framework preset** | **None** |
| **Root directory** | *(empty / repository root)* |
| **Build command** | `corepack enable && pnpm install --filter @retro-gaming/web... && pnpm --filter @retro-gaming/web build` |
| **Build output directory** | `apps/web/out` |
| **Deploy command** | *(leave empty)* |

If you use this alternative, either keep dashboard output as `apps/web/out`, or move/copy `wrangler.toml` accordingly — the in-repo file under `apps/web` expects **Root directory = `apps/web`**.

### Environment variables (Production + Preview)

```
NODE_VERSION=20
NEXT_PUBLIC_APPWRITE_ENDPOINT=https://nyc.cloud.appwrite.io/v1
NEXT_PUBLIC_APPWRITE_PROJECT_ID=6b0cc6c7002339fafca8
NEXT_PUBLIC_APPWRITE_DATABASE_ID=vexis
```

Do **not** set `APPWRITE_API_KEY` on Pages.

`--filter @retro-gaming/web...` installs the web app + `@retro-gaming/shared` only — **Electron / `apps/desktop` are skipped**, so Pages does not need Wine or Electron.

---

## After deploy

1. Copy the `*.pages.dev` hostname (**no** `https://`).
2. Appwrite → **Auth** → **Settings** → **Platforms** → **Web** → add that hostname (keep `localhost` for local).
3. Confirm the site shows the **Vexis** companion (sign-in), not Cloudflare Hello World.

---

## Why not OpenNext / next-on-pages yet

Static export is enough for first dogfood (client-side Appwrite). If later you need Next Route Handlers on the edge, switch off `output: "export"` and adopt `@opennextjs/cloudflare` or `@cloudflare/next-on-pages` — that is a separate change.

---

## Local check (same artifact Pages serves)

```bash
corepack enable
pnpm install --filter @retro-gaming/web...
pnpm --filter @retro-gaming/web build
# → apps/web/out
npx --yes serve apps/web/out
```

### Manual upload (optional — still Pages, not Workers)

From a machine where Jacob is logged into Cloudflare:

```bash
pnpm --filter @retro-gaming/web build
cd apps/web && npx wrangler pages deploy out --project-name=vexis-web
```

Never: `npx wrangler deploy` at the repo root (Workers / Hello World path).
