"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import ProfileView from "./ProfileView";

type Props = {
  /** Build-time param (often `_` shell for static export). */
  initialUsername?: string;
};

/**
 * Resolve `/profile/{username}` from the live pathname so Cloudflare 200
 * rewrites onto `/profile-shell` still show the correct player.
 */
export default function ProfileUsernameClient({ initialUsername }: Props) {
  const pathname = usePathname();
  const [username, setUsername] = useState(() =>
    resolveUsername(pathname, initialUsername),
  );

  useEffect(() => {
    setUsername(resolveUsername(pathname, initialUsername));
  }, [pathname, initialUsername]);

  if (!username) {
    return (
      <div className="profile-page flex min-h-[50vh] items-center justify-center bg-[#09090B] px-5 text-[#94A3B8]">
        Loading profile…
      </div>
    );
  }

  return <ProfileView username={username} />;
}

function resolveUsername(
  pathname: string | null,
  initial?: string,
): string {
  // Ignore the shell path itself (/profile-shell) — only real /profile/{user} handles.
  if (pathname === "/profile-shell" || pathname === "/profile-shell/") {
    return "";
  }
  const fromPath = pathname?.match(/^\/profile\/([^/]+)\/?$/)?.[1];
  let raw = fromPath || initial || "";
  try {
    raw = decodeURIComponent(raw);
  } catch {
    // keep raw
  }
  // Legacy static-export placeholder — treat as unresolved.
  if (raw === "_" || raw === "profile-shell") return "";
  return raw;
}
