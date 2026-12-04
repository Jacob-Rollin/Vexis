"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { isConvexConfigured } from "@retro-gaming/shared";
import ConvexProfileView from "./ConvexProfileView";
import ProfileView from "./ProfileView";

type Props = {
  /** Build-time param (often `_` shell for static export). */
  initialUsername?: string;
};

/**
 * Public `/profile/{username}` entry (soft nav + Cloudflare profile-shell rewrite).
 * Always mounts the shared ProfileView — username is resolved from the live
 * browser path (CF keeps `/profile/{user}` in the bar while serving the shell).
 */
export default function ProfileUsernameClient({ initialUsername }: Props) {
  const pathname = usePathname();
  const [username, setUsername] = useState(() =>
    resolvePublicUsername(pathname, initialUsername),
  );

  useEffect(() => {
    setUsername(resolvePublicUsername(pathname, initialUsername));
  }, [pathname, initialUsername]);

  if (isConvexConfigured()) {
    return (
      <ConvexProfileView
        username={username || undefined}
        isOwnProfile={false}
      />
    );
  }

  return (
    <ProfileView
      username={username || undefined}
      resolveFromPath
      isOwnProfile={false}
    />
  );
}

/** Prefer window.location (CF rewrite), then Next pathname, then static param. */
export function resolvePublicUsername(
  pathname: string | null | undefined,
  initial?: string,
): string {
  const fromWindow =
    typeof window !== "undefined"
      ? usernameFromProfilePath(window.location.pathname)
      : "";
  if (fromWindow) return fromWindow;

  const fromPath = usernameFromProfilePath(pathname ?? "");
  if (fromPath) return fromPath;

  return sanitizeUsername(initial ?? "");
}

/**
 * CF Workers SPA helper — extract handle after `/profile/`.
 * decodeURIComponent(pathname.split('/profile/')[1]?.replace(/\/$/, '') || '')
 */
export function usernameFromProfilePath(pathname: string): string {
  // Ignore the shell document path itself (rewrite target).
  if (
    pathname === "/profile-shell" ||
    pathname === "/profile-shell/" ||
    pathname.endsWith("/profile-shell") ||
    pathname.endsWith("/profile-shell/")
  ) {
    return "";
  }
  let raw = "";
  try {
    raw = decodeURIComponent(
      pathname.split("/profile/")[1]?.replace(/\/$/, "") || "",
    );
  } catch {
    raw = pathname.split("/profile/")[1]?.replace(/\/$/, "") || "";
  }
  return sanitizeUsername(raw);
}

function sanitizeUsername(raw: string): string {
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed === "_" ||
    trimmed === "profile-shell" ||
    trimmed === "shell"
  ) {
    return "";
  }
  // Drop query/hash if a caller passed a full leftover segment.
  return trimmed.split(/[?#]/)[0]!.trim();
}
