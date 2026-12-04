import { v } from "convex/values";
import { internalQuery } from "./_generated/server";

/** Owner RA link payload for the sync action (non-Node query). */
export const load = internalQuery({
  args: { userId: v.id("users") },
  returns: v.union(
    v.object({
      ra_username: v.union(v.string(), v.null()),
      ra_api_key: v.union(v.string(), v.null()),
      vx_score: v.number(),
      sync_level: v.number(),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const doc = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .unique();
    if (!doc) return null;
    return {
      ra_username: doc.ra_username,
      ra_api_key: doc.ra_api_key ?? null,
      vx_score: doc.vx_score,
      sync_level: doc.sync_level,
    };
  },
});
