# Deploy `apps/web` to Cloudflare Pages

**Pages only — not Workers.** Do **not** run `npx wrangler deploy` (or any Workers deploy) at the monorepo root. That hits pnpm workspace detection and fails with:

> Cloudflare application detection logic has been run in the root of a workspace instead of targeting a specific project.

There is **no** root `wrangler.toml` on purpose. Phase 2 uses a **static export** of the Next.js companion (`output: "export"` → `apps/web/out`). Auth is browser → Appwrite; no Next server on Pages.

Repo: https://github.com/Jacob-Rollin/vexis

---

## Exact settings to paste (dashboard)

[Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → `Jacob-Rollin/vexis`.

Use a **Pages** project (Git integration). If the UI offers “Workers” / `wrangler deploy`, skip that path.

### Recommended (root directory = `apps/web`)

| Setting | Paste this |
|---------|------------|
| **Project name** | `vexis-web` (or any unique name) |
| **Production branch** | `main` (or `cursor/phase-2-min-dogfood-a40a` for a preview project) |
| **Framework preset** | **None** |
| **Root directory** | `apps/web` |
| **Build command** | `cd ../.. && corepack enable && pnpm install --filter @retro-gaming/web... && pnpm --filter @retro-gaming/web build` |
| **Build output directory** | `out` |
| **Deploy command** | *(leave empty — Pages uploads `out` automatically)* |

### Alternative (root directory = repo `/`)

Only if the dashboard won’t accept `apps/web` as root:

| Setting | Paste this |
|---------|------------|
| **Framework preset** | **None** |
| **Root directory** | *(empty / repository root)* |
| **Build command** | `corepack enable && pnpm install --filter @retro-gaming/web... && pnpm --filter @retro-gaming/web build` |
| **Build output directory** | `apps/web/out` |
| **Deploy command** | *(leave empty)* |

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
npx wrangler pages deploy apps/web/out --project-name=vexis-web
```

Never: `npx wrangler deploy` at the repo root.
