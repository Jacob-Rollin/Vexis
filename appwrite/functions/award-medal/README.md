# Function: `awardMedal`

Idempotent Medal unlock. Optional body `awardKey` (e.g. `bounty-console-hopper:2025-12-02`)
scopes weekly bounty re-awards of the same catalog medal. Recalculates `profiles.vx_score`
as the sum of unlocked `user_medals` catalog `vx_value` (not a blind increment), recomputes Sync Level,
and auto-grants Apex `sys_vexis_pioneer` when all other system Medals are unlocked.
Idempotent re-awards also heal a drifted `vx_score`.

## Deploy (Appwrite Cloud)

1. Create Function id `awardMedal`, runtime Node 18+, entry `src/main.js`.
2. Set env: `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, `APPWRITE_API_KEY`, `APPWRITE_DATABASE_ID=vexis`.
3. API key scopes: `databases.read`, `databases.write` (or document CRUD on `medals_catalog`, `user_medals`, `profiles`).
4. Enable execute permission for `users` (JWT required).
5. Deploy this folder (`package.json` + `src/`).

## Invoke (client)

```ts
await clients.functions.createExecution(
  "awardMedal",
  JSON.stringify({ medalId: "sys_first_boot" }),
  false, // async
  "/",
  "POST",
  { "content-type": "application/json" },
);
```

See `docs/appwrite-medals.md` and shared `requestMedalAward()`.
