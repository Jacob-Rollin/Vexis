# Convex migration (Phase 1)

Appwrite Free org is suspended (Database reads over quota). Jacob refused Pro. **Target backend: Convex Free.**

Project-store plan: cutover doc in the Vexis Project Context (`docs/appwrite-cutover-plan.md`).

## Phase 1 (this PR)

- `convex/` — Auth (username + password), `users` + `profiles` schema, bootstrap/status mutations
- Web + desktop `ConvexAuthProvider` behind `DATA_BACKEND=convex`
- Web login/signup UI path for Convex (username, not email)
- Placeholder `convex/_generated/` until Jacob runs `npx convex dev`

## Jacob setup

```bash
pnpm install
npx convex login
npx convex dev   # create project "vexis", US region
```

Env (local only):

```bash
# web
NEXT_PUBLIC_CONVEX_URL=https://….convex.cloud
NEXT_PUBLIC_DATA_BACKEND=convex

# desktop
VITE_CONVEX_URL=https://….convex.cloud
VITE_DATA_BACKEND=convex
```

Commit the real `convex/_generated/` output from `convex dev`.

Re-create dogfood accounts (passwords do not transfer from Appwrite).

## Later phases

2. Friends + presence subscriptions  
3. Messages + `awardMedal` mutation + medals tables  
4. Sessions / invites / user_games; stop Appwrite sync into D1  

Keep Cloudflare Worker for RA / SteamGridDB / Releases. Supabase stays deprecated.
