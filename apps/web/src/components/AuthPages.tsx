"use client";

import ConvexAuthPages from "./ConvexAuthPages";

type Mode = "login" | "signup";

type Props = {
  mode: Mode;
};

/**
 * Full-page login / signup — Convex username+password only.
 * Appwrite email auth is retired (hard-cut).
 */
export default function AuthPages({ mode }: Props) {
  return <ConvexAuthPages mode={mode} />;
}
