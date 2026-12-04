"use client";

import { isConvexConfigured } from "@retro-gaming/shared";
import ConvexProfileView from "./ConvexProfileView";
import ProfileView from "./ProfileView";

/** Own `/profile` — Convex vs Appwrite. */
export default function ProfilePageSwitch() {
  if (isConvexConfigured()) {
    return <ConvexProfileView isOwnProfile />;
  }
  return <ProfileView isOwnProfile />;
}
