# Convex migration (Phase 1)

Appwrite Free org is suspended (Database reads over quota). Jacob refused Pro. **Target backend: Convex Free.**

Project-store plan: cutover doc in the Vexis Project Context (`docs/appwrite-cutover-plan.md`).

## Phase 1 (this PR)

- `convex/` — Auth (username + password), `users` + `profiles` schema, bootstrap/status mutations
- Web + desktop `ConvexAuthProvider` behind `DATA_BACKEND=convex`
- Web login/signup UI path for Convex (username, not email)
- Placeholder `convex/_generated/` until Jacob runs `npx convex dev`

## Live deployment

- **URL:** `https://uncommon-fly-691.convex.cloud/` (Jacob, 2026-12-03 America/Chicago)
- **Env examples** already point web/desktop at this URL + `DATA_BACKEND=convex`

### Deploy functions (required once)

Cloud agents cannot interactively `convex login`. Pick **one**:

**A — Deploy key (preferred for agents/CI)**  
1. Convex Dashboard → project → **Settings → Deploy Keys** → create production deploy key.  
2. Put it in local `.env.local` as `CONVEX_DEPLOY_KEY=…` (gitignored) **or** add as a Cursor/CI secret.  
3. From repo root on this branch: `pnpm exec convex deploy -y`

**B — Laptop**  
```bash
pnpm install
npx convex login
npx convex dev   # links directory + pushes schema/Auth/functions; commit updated convex/_generated/
```

Until functions are pushed, signup/signin will fail against an empty deployment.

Re-create dogfood accounts after deploy succeeds (passwords do not transfer from Appwrite).

## Later phases

2. Friends + presence subscriptions  
3. Messages + `awardMedal` mutation + medals tables  
4. Sessions / invites / user_games; stop Appwrite sync into D1  

Keep Cloudflare Worker for RA / SteamGridDB / Releases. Supabase stays deprecated.
