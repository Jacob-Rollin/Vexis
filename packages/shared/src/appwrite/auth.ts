import { ID, Permission, Query, Role, type Models } from "appwrite";
import type { AppwriteClients } from "./client";
import { APPWRITE_BUCKETS, APPWRITE_COLLECTIONS } from "./constants";
import {
  poolSrcFromLegacyUploadName,
  resolveAvatarSrc,
} from "../avatars/resolveAvatarSrc";
import type { Profile, ProfileStatus } from "../types";

/**
 * Parse an Appwrite Storage view/preview/download URL into bucket + file ids.
 * Used to heal file ACLs so `<img src>` works without session cookies.
 */
export function parseAvatarStorageRef(
  url: string | null | undefined,
): { bucketId: string; fileId: string } | null {
  if (!url) return null;
  const raw = String(url).trim();
  if (!raw) return null;
  try {
    const href = raw.startsWith("//") ? `https:${raw}` : raw;
    const u = new URL(href, "https://placeholder.local");
    const m = u.pathname.match(
      /\/storage\/buckets\/([^/]+)\/files\/([^/]+)\//i,
    );
    if (!m?.[1] || !m?.[2]) return null;
    return { bucketId: decodeURIComponent(m[1]), fileId: decodeURIComponent(m[2]) };
  } catch {
    return null;
  }
}

/**
 * Grant `read("any")` on an avatar file so mobile Safari / Chrome can load the
 * getFileView URL in an `<img>` without third-party Appwrite session cookies.
 * Best-effort — no-ops when the caller is not the file owner.
 */
export async function ensureAvatarFilePublic(
  clients: AppwriteClients,
  avatarUrl: string | null | undefined,
): Promise<void> {
  const ref = parseAvatarStorageRef(avatarUrl);
  if (!ref) return;
  try {
    const user = await clients.account.get();
    await clients.storage.updateFile(ref.bucketId, ref.fileId, undefined, [
      Permission.read(Role.any()),
      Permission.update(Role.user(user.$id)),
      Permission.delete(Role.user(user.$id)),
    ]);
  } catch {
    /* not owner / already public / missing */
  }
}

/** Own-profile soft TTL — boot/progress remounts must not re-getDocument. */
const OWN_PROFILE_TTL_MS = 600_000;
let ownProfileMem: {
  userId: string;
  at: number;
  profile: Profile | null;
} | null = null;

export function invalidateOwnProfileCache(userId?: string): void {
  if (!userId || ownProfileMem?.userId === userId) ownProfileMem = null;
}

function seedOwnProfileCache(userId: string, profile: Profile | null): void {
  ownProfileMem = { userId, at: Date.now(), profile };
}

/**
 * Rewrite legacy pool-to-Storage uploads (`vexis-avatar-NN.png`) back to the
 * canonical `/avatars/avatar-NN.png` path so friends list / profile / website
 * all show the same neon pool portrait (not a frozen Storage snapshot).
 * Custom WebP crops are left on Storage. Best-effort — owner session only.
 */
export async function healLegacyPoolAvatarUpload(
  clients: AppwriteClients,
  profile: Profile,
): Promise<Profile> {
  const ref = parseAvatarStorageRef(profile.avatar_url);
  if (!ref || ref.bucketId !== APPWRITE_BUCKETS.avatars) return profile;
  try {
    const file = await clients.storage.getFile(ref.bucketId, ref.fileId);
    const pool = poolSrcFromLegacyUploadName(file.name);
    if (!pool || pool === profile.avatar_url) return profile;
    const doc = await clients.databases.updateDocument(
      clients.databaseId,
      APPWRITE_COLLECTIONS.profiles,
      profile.id,
      { avatar_url: pool },
    );
    const next = mapProfile(doc);
    seedOwnProfileCache(profile.id, next);
    return next;
  } catch {
    return profile;
  }
}

const USERNAME_RE = /^[a-zA-Z0-9_]{3,32}$/;

export type SignUpInput = {
  email: string;
  password: string;
  username: string;
  displayName?: string;
  /** Absolute pool path (`/avatars/avatar-04.png`) or Appwrite file URL. */
  avatarUrl?: string | null;
};

export type SignInInput = {
  email: string;
  password: string;
};

/** Minimal identity for AuthSession — Appwrite User or Convex stub. */
export type AuthSessionUser = {
  $id: string;
  email?: string | null;
  name?: string | null;
};

export type AuthSession = {
  user: AuthSessionUser;
  profile: Profile | null;
};

type ProfileDoc = Models.Document & {
  user_id?: string;
  username?: string;
  display_name?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  status?: ProfileStatus;
  current_game_title?: string | null;
  current_console?: string | null;
  ra_username?: string | null;
  is_pro?: boolean;
  vx_score?: number | null;
  sync_level?: number | null;
  pinned_medals?: string[] | null;
  banner_theme?: string | null;
  favorite_system?: string | null;
  is_founder?: boolean | null;
  avatar_frame?: string | null;
  play_streak_days?: number | null;
  last_active_date?: string | null;
  signature_game_title?: string | null;
  signature_game_cover?: string | null;
};

function mapPinnedMedals(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((id) => (typeof id === "string" ? id.trim() : ""))
    .filter(Boolean)
    .slice(0, 3);
}

function mapProfile(doc: Models.Document): Profile {
  const d = doc as ProfileDoc;
  const banner =
    typeof d.banner_theme === "string" && d.banner_theme.trim()
      ? d.banner_theme.trim()
      : "indigo-horizon";
  const rawAvatar =
    typeof d.avatar_url === "string" && d.avatar_url.trim()
      ? d.avatar_url.trim()
      : null;
  return {
    id: d.$id,
    user_id: String(d.user_id ?? d.$id),
    username: String(d.username ?? ""),
    display_name: d.display_name ?? null,
    // Canonical pool paths / Storage ?project= so every surface shows the same src.
    avatar_url: rawAvatar ? resolveAvatarSrc(rawAvatar) : null,
    bio: d.bio ?? null,
    status: d.status ?? "offline",
    current_game_title: d.current_game_title ?? null,
    current_console: d.current_console ?? null,
    ra_username: d.ra_username ?? null,
    is_pro: Boolean(d.is_pro),
    vx_score: Number(d.vx_score ?? 0),
    sync_level: Math.max(1, Number(d.sync_level ?? 1)),
    pinned_medals: mapPinnedMedals(d.pinned_medals),
    banner_theme: banner,
    favorite_system:
      typeof d.favorite_system === "string" && d.favorite_system.trim()
        ? d.favorite_system.trim()
        : null,
    is_founder: Boolean(d.is_founder),
    avatar_frame:
      typeof d.avatar_frame === "string" && d.avatar_frame.trim()
        ? d.avatar_frame.trim()
        : null,
    play_streak_days: Math.max(0, Math.floor(Number(d.play_streak_days ?? 0))),
    last_active_date:
      typeof d.last_active_date === "string" && d.last_active_date.trim()
        ? d.last_active_date.trim()
        : null,
    signature_game_title:
      typeof d.signature_game_title === "string" && d.signature_game_title.trim()
        ? d.signature_game_title.trim()
        : null,
    signature_game_cover:
      typeof d.signature_game_cover === "string" && d.signature_game_cover.trim()
        ? d.signature_game_cover.trim()
        : null,
    created_at: d.$createdAt,
    updated_at: d.$updatedAt,
  };
}

export function validateUsername(username: string): string | null {
  if (!USERNAME_RE.test(username)) {
    return "Username must be 3–32 characters: letters, numbers, underscore.";
  }
  return null;
}

/** Create email account, session, and matching `profiles` document. */
export async function signUp(
  clients: AppwriteClients,
  input: SignUpInput,
): Promise<AuthSession> {
  const username = input.username.trim();
  const usernameError = validateUsername(username);
  if (usernameError) {
    throw new Error(usernameError);
  }

  const displayName = (input.displayName ?? username).trim() || username;

  await clients.account.create(
    ID.unique(),
    input.email.trim(),
    input.password,
    displayName,
  );

  await clients.account.createEmailPasswordSession(
    input.email.trim(),
    input.password,
  );

  const user = await clients.account.get();

  const avatarUrl = input.avatarUrl?.trim() || null;

  const profileDoc = await clients.databases.createDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.profiles,
    user.$id,
    {
      user_id: user.$id,
      username,
      display_name: displayName,
      status: "online",
      is_pro: false,
      ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
    },
  );

  return { user, profile: mapProfile(profileDoc) };
}

export async function signIn(
  clients: AppwriteClients,
  input: SignInInput,
): Promise<AuthSession> {
  await clients.account.createEmailPasswordSession(
    input.email.trim(),
    input.password,
  );
  return getSession(clients);
}

/**
 * Email a password-reset link. `redirectUrl` must be allowlisted in the
 * Appwrite project (Platform / Deep links). Appwrite appends `userId` + `secret`.
 */
export async function requestPasswordRecovery(
  clients: AppwriteClients,
  email: string,
  redirectUrl: string,
): Promise<void> {
  const trimmed = email.trim();
  if (!trimmed) throw new Error("Enter the email for your Vexis account.");
  await clients.account.createRecovery(trimmed, redirectUrl);
}

/** Complete a recovery link from `/reset-password?userId=&secret=`. */
export async function completePasswordRecovery(
  clients: AppwriteClients,
  input: { userId: string; secret: string; password: string },
): Promise<void> {
  const userId = input.userId.trim();
  const secret = input.secret.trim();
  const password = input.password;
  if (!userId || !secret) {
    throw new Error("This reset link is missing or expired. Request a new one.");
  }
  if (password.length < 8) {
    throw new Error("Password must be at least 8 characters.");
  }
  await clients.account.updateRecovery(userId, secret, password);
}

export async function signOut(clients: AppwriteClients): Promise<void> {
  try {
    const profile = await getProfileForCurrentUser(clients);
    if (profile) {
      await clients.databases.updateDocument(
        clients.databaseId,
        APPWRITE_COLLECTIONS.profiles,
        profile.id,
        {
          status: "offline",
          current_game_title: null,
          current_console: null,
        },
      );
    }
  } catch {
    // Best-effort status flip; always clear the session.
  }
  invalidateOwnProfileCache();
  await clients.account.deleteSession("current");
}

export async function getSession(
  clients: AppwriteClients,
): Promise<AuthSession> {
  const user = await clients.account.get();
  let profile = await getProfileForCurrentUser(clients);
  if (profile && profile.status === "offline") {
    try {
      await clients.databases.updateDocument(
        clients.databaseId,
        APPWRITE_COLLECTIONS.profiles,
        profile.id,
        { status: "online" },
      );
      profile.status = "online";
      seedOwnProfileCache(user.$id, profile);
    } catch {
      // Ignore — profile may lack update permission mid-bootstrap.
    }
  }
  // Heal legacy private avatar files so mobile <img> loads succeed.
  // Also rewrite old pool→Storage uploads to canonical /avatars paths so
  // friends list matches the neon pool the owner selected (not a snapshot).
  if (profile?.avatar_url) {
    void ensureAvatarFilePublic(clients, profile.avatar_url);
    profile = await healLegacyPoolAvatarUpload(clients, profile);
    seedOwnProfileCache(user.$id, profile);
  }
  return { user, profile };
}

export async function getProfileForCurrentUser(
  clients: AppwriteClients,
  opts?: { force?: boolean },
): Promise<Profile | null> {
  try {
    const user = await clients.account.get();
    if (
      !opts?.force &&
      ownProfileMem &&
      ownProfileMem.userId === user.$id &&
      Date.now() - ownProfileMem.at < OWN_PROFILE_TTL_MS
    ) {
      return ownProfileMem.profile;
    }
    try {
      const byId = await clients.databases.getDocument(
        clients.databaseId,
        APPWRITE_COLLECTIONS.profiles,
        user.$id,
      );
      const profile = mapProfile(byId);
      seedOwnProfileCache(user.$id, profile);
      return profile;
    } catch {
      const list = await clients.databases.listDocuments(
        clients.databaseId,
        APPWRITE_COLLECTIONS.profiles,
        [Query.equal("user_id", user.$id), Query.limit(1)],
      );
      if (list.documents.length === 0) {
        seedOwnProfileCache(user.$id, null);
        return null;
      }
      const profile = mapProfile(list.documents[0]!);
      seedOwnProfileCache(user.$id, profile);
      return profile;
    }
  } catch {
    return null;
  }
}

export async function ensureProfile(
  clients: AppwriteClients,
  opts: { username: string; displayName?: string },
): Promise<Profile> {
  const existing = await getProfileForCurrentUser(clients);
  if (existing) return existing;

  const user = await clients.account.get();
  const username = opts.username.trim();
  const usernameError = validateUsername(username);
  if (usernameError) throw new Error(usernameError);

  const displayName = (opts.displayName ?? username).trim() || username;
  const doc = await clients.databases.createDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.profiles,
    user.$id,
    {
      user_id: user.$id,
      username,
      display_name: displayName,
      status: "online",
      is_pro: false,
    },
  );
  const profile = mapProfile(doc);
  seedOwnProfileCache(user.$id, profile);
  return profile;
}

export async function updateProfileStatus(
  clients: AppwriteClients,
  profileId: string,
  status: ProfileStatus,
  opts?: { current?: Profile | null },
): Promise<Profile> {
  // Skip no-op writes — free-tier write budget.
  if (opts?.current && opts.current.id === profileId && opts.current.status === status) {
    return opts.current;
  }
  const doc = await clients.databases.updateDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.profiles,
    profileId,
    { status },
  );
  const profile = mapProfile(doc);
  seedOwnProfileCache(profileId, profile);
  return profile;
}

/** Optional avatar upload into the `avatars` bucket; updates `profiles.avatar_url`. */
export async function uploadAvatar(
  clients: AppwriteClients,
  profileId: string,
  file: File,
): Promise<Profile> {
  const user = await clients.account.get();
  // Public read is required: <img src={getFileView}> cannot send Appwrite
  // session headers, and mobile browsers block third-party cookies to
  // *.cloud.appwrite.io — private files 401 and VexisAvatar falls back to
  // avatar-01 (wrong portrait vs desktop).
  const uploaded = await clients.storage.createFile(
    APPWRITE_BUCKETS.avatars,
    ID.unique(),
    file,
    [
      Permission.read(Role.any()),
      Permission.update(Role.user(user.$id)),
      Permission.delete(Role.user(user.$id)),
    ],
  );

  const avatarUrl = clients.storage.getFileView(
    APPWRITE_BUCKETS.avatars,
    uploaded.$id,
  );

  const doc = await clients.databases.updateDocument(
    clients.databaseId,
    APPWRITE_COLLECTIONS.profiles,
    profileId,
    { avatar_url: avatarUrl.toString() },
  );
  const profile = mapProfile(doc);
  seedOwnProfileCache(profileId, profile);
  return profile;
}
