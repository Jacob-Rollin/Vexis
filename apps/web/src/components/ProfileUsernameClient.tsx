"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import ProfileView from "./ProfileView";

type Props = {
  /** Build-time param (often `_` shell for static export). */
  initialUsername?: string;
};

/**
 * `/profile/{username}` — same Appwrite-era ProfileView chrome as own card.
 * Auth-gated: guests see sign-in; no Convex profile/medal reads while logged out.
 */
export default function ProfileUsernameClient({ initialUsername }: Props) {
  const pathname = usePathname();
  const [username, setUsername] = useState(() =>
    resolvePublicUsername(pathname, initialUsername),
  );

  useEffect(() => {
    setUsername(resolvePublicUsername(pathname, initialUsername));
  }, [pathname, initialUsername]);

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

export function usernameFromProfilePath(pathname: string): string {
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
  return trimmed.split(/[?#]/)[0]!.trim();
}
