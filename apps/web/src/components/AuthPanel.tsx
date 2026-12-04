"use client";

import type { AuthSession } from "@retro-gaming/shared";
import ConvexAuthPanel from "./ConvexAuthPanel";

export type AuthMode = "sign-in" | "sign-up" | "forgot";

type Props = {
  onAuthed: (session: AuthSession) => void;
  initialMode?: AuthMode;
};

/**
 * Compact sign-in (drawer / modal) — Convex only.
 * Sign-up always routes to full `/signup` from SiteChrome.
 */
export default function AuthPanel({ onAuthed }: Props) {
  return <ConvexAuthPanel onAuthed={onAuthed} />;
}
