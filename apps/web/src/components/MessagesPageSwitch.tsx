"use client";

import { Suspense } from "react";
import { isConvexConfigured } from "@retro-gaming/shared";
import ConvexFriendsChatView from "./ConvexFriendsChatView";
import FriendsChatView from "./FriendsChatView";

/** `/messages` — Convex vs Appwrite. */
export default function MessagesPageSwitch() {
  const View = isConvexConfigured()
    ? ConvexFriendsChatView
    : FriendsChatView;
  return (
    <Suspense
      fallback={
        <div className="hub-page">
          <p className="hub-empty">Loading messages…</p>
        </div>
      }
    >
      <View />
    </Suspense>
  );
}
