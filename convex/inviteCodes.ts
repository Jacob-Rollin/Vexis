import { getAuthUserId } from "@convex-dev/auth/server";
import { makeFunctionReference } from "convex/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";

/** Avoid importing `api` here (circular: this module is part of `api`). */
const signUpWithUsernamePassword = makeFunctionReference<
  "mutation",
  { username: string; password: string },
  | {
      status: "complete";
      tokens: {
        accessToken: string;
        refreshToken: string;
        refreshTokenExpiresAt: number;
        userId: string;
      };
    }
  | {
      status: "error";
      userError: {
        error: string;
        minimumLength?: number;
        maximumLength?: number;
      };
    }
>("auth:signUpWithUsernamePassword");

/** Crockford-ish alphabet — no I/O/0/1 to stay readable. */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LEN = 10;

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function generateInviteCode(): string {
  const bytes = new Uint8Array(CODE_LEN);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < CODE_LEN; i++) {
    out += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length]!;
  }
  return out;
}

async function requireAdmin(ctx: QueryCtx | MutationCtx) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new Error("Not authenticated");
  const profile = await ctx.db
    .query("profiles")
    .withIndex("by_userId", (q) => q.eq("userId", userId as Id<"users">))
    .unique();
  if (!profile?.is_admin) {
    throw new Error("Admin only");
  }
  return { userId: userId as Id<"users">, profile };
}

async function insertUniqueCode(
  ctx: MutationCtx,
  opts: {
    grantsAdmin: boolean;
    createdBy: Id<"users"> | null;
  },
): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateInviteCode();
    const existing = await ctx.db
      .query("invite_codes")
      .withIndex("by_code", (q) => q.eq("code", code))
      .unique();
    if (existing) continue;
    await ctx.db.insert("invite_codes", {
      code,
      grantsAdmin: opts.grantsAdmin,
      createdAt: Date.now(),
      createdBy: opts.createdBy,
    });
    return code;
  }
  throw new Error("Could not generate a unique invite code");
}

function authErrorMessage(result: {
  status?: string;
  userError?: {
    error?: string;
    minimumLength?: number;
    maximumLength?: number;
  };
}): string {
  const code = result.userError?.error;
  switch (code) {
    case "USERNAME_TAKEN":
      return "That username is already taken.";
    case "USERNAME_TOO_SHORT":
      return `Username must be at least ${result.userError?.minimumLength ?? 3} characters.`;
    case "USERNAME_TOO_LONG":
      return `Username must be at most ${result.userError?.maximumLength ?? 32} characters.`;
    case "USERNAME_HAS_INVALID_CHARACTERS":
    case "USERNAME_HAS_SURROUNDING_WHITESPACE":
      return "Username can only use letters, numbers, and underscores.";
    case "PASSWORD_TOO_SHORT":
      return `Password must be at least ${result.userError?.minimumLength ?? 8} characters.`;
    case "PASSWORD_TOO_COMMON":
    case "PASSWORD_HAS_SURROUNDING_WHITESPACE":
      return "Choose a less common password.";
    default:
      return "Could not create account. Check your invite code and try again.";
  }
}

/**
 * Atomic invite redeem + Convex Auth signup.
 * Invalid/used code → clear error, no account.
 * Auth validation failure → throws so the invite delete rolls back.
 */
export const signUpWithInvite = mutation({
  args: {
    username: v.string(),
    password: v.string(),
    inviteCode: v.string(),
  },
  returns: v.object({
    status: v.literal("complete"),
    tokens: v.object({
      accessToken: v.string(),
      refreshToken: v.string(),
      refreshTokenExpiresAt: v.number(),
      userId: v.string(),
    }),
  }),
  handler: async (
    ctx,
    { username, password, inviteCode },
  ): Promise<{
    status: "complete";
    tokens: {
      accessToken: string;
      refreshToken: string;
      refreshTokenExpiresAt: number;
      userId: string;
    };
  }> => {
    const code = normalizeCode(inviteCode);
    if (code.length < 8 || code.length > 12) {
      throw new Error("Invalid or used invite code");
    }

    const row = await ctx.db
      .query("invite_codes")
      .withIndex("by_code", (q) => q.eq("code", code))
      .unique();
    if (!row) {
      throw new Error("Invalid or used invite code");
    }

    const grantsAdmin = row.grantsAdmin;
    await ctx.db.delete(row._id);

    // One-shot ticket so users.createUser allows this signup only.
    await ctx.db.insert("signup_tickets", {
      grantsAdmin,
      createdAt: Date.now(),
    });

    const result = await ctx.runMutation(signUpWithUsernamePassword, {
      username,
      password,
    });

    if (result.status !== "complete") {
      // Roll back invite delete + ticket by aborting the transaction.
      throw new Error(authErrorMessage(result));
    }

    return {
      status: "complete" as const,
      tokens: result.tokens,
    };
  },
});

/** Unused invite codes for the admin dashboard (used codes are deleted). */
export const listUnused = query({
  args: {},
  returns: v.array(
    v.object({
      id: v.id("invite_codes"),
      code: v.string(),
      grantsAdmin: v.boolean(),
      createdAt: v.number(),
    }),
  ),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const rows = await ctx.db.query("invite_codes").take(200);
    return rows
      .map((row) => ({
        id: row._id,
        code: row.code,
        grantsAdmin: row.grantsAdmin,
        createdAt: row.createdAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/** Mint one or more opaque invite codes (admin only). */
export const mint = mutation({
  args: {
    count: v.optional(v.number()),
  },
  returns: v.array(v.string()),
  handler: async (ctx, { count }) => {
    const { userId } = await requireAdmin(ctx);
    const n = Math.min(Math.max(Math.floor(count ?? 1), 1), 25);
    const codes: string[] = [];
    for (let i = 0; i < n; i++) {
      codes.push(
        await insertUniqueCode(ctx, {
          grantsAdmin: false,
          createdBy: userId,
        }),
      );
    }
    return codes;
  },
});

/**
 * Seed the first bootstrap invite (grants admin) before any accounts exist.
 * Idempotent: returns the existing unused bootstrap code if already seeded.
 * Run via deploy key: `npx convex run inviteCodes:seedBootstrapInvite`
 */
export const seedBootstrapInvite = internalMutation({
  args: {},
  returns: v.object({
    code: v.string(),
    created: v.boolean(),
  }),
  handler: async (ctx) => {
    const existingCodes = await ctx.db.query("invite_codes").take(50);
    const bootstrap = existingCodes.find((row) => row.grantsAdmin);
    if (bootstrap) {
      return { code: bootstrap.code, created: false };
    }

    const profiles = await ctx.db.query("profiles").take(50);
    if (profiles.some((p) => p.is_admin)) {
      throw new Error(
        "An admin already exists — use inviteCodes:mint after signing in",
      );
    }

    if (existingCodes.length > 0) {
      throw new Error(
        "Non-bootstrap invite codes already exist — clear or redeem them first",
      );
    }

    const code = await insertUniqueCode(ctx, {
      grantsAdmin: true,
      createdBy: null,
    });
    return { code, created: true };
  },
});

/** Owner check for Profile → Admin chrome. */
export const amIAdmin = query({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return false;
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId as Id<"users">))
      .unique();
    return Boolean(profile?.is_admin);
  },
});

/** Apply pending admin grant after profile exists (internal). */
export const applyAdminGrant = internalMutation({
  args: {
    userId: v.id("users"),
  },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    const grant = await ctx.db
      .query("pending_admin_grants")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .unique();
    if (!grant) return null;

    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .unique();
    if (profile && !profile.is_admin) {
      await ctx.db.patch(profile._id, { is_admin: true });
    }
    await ctx.db.delete(grant._id);
    return null;
  },
});
