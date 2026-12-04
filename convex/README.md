# Vexis Convex backend (Phase 1)

Auth (username + password) + `profiles` table. Replaces frozen Appwrite Cloud for new dogfood accounts.

## Jacob — one-time link

```bash
# from repo root
pnpm install
npx convex login
npx convex dev
# create project "vexis", US region; leave the watcher running while developing
```

Then set local env (do not commit values):

| App | Vars |
| --- | --- |
| Web | `NEXT_PUBLIC_CONVEX_URL=…` · `NEXT_PUBLIC_DATA_BACKEND=convex` |
| Desktop | `VITE_CONVEX_URL=…` · `VITE_DATA_BACKEND=convex` |

Commit whatever `convex/_generated/` `npx convex dev` writes.

## Phase map

1. **This folder** — Auth + profiles  
2. Friends + presence subscriptions  
3. Messages + `awardMedal` mutation + medals tables  
4. Sessions / invites / user_games; stop Appwrite  

Email recovery (Resend) is intentionally later so dogfood does not need a verified domain first.
