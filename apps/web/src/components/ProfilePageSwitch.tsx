"use client";

import ConvexProfileView from "./ConvexProfileView";

/** Own `/profile` — Convex only (Appwrite hard-cut). */
export default function ProfilePageSwitch() {
  return <ConvexProfileView isOwnProfile />;
}
