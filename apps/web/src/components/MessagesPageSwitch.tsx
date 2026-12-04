"use client";

import { Suspense } from "react";
import ConvexFriendsChatView from "./ConvexFriendsChatView";

/** `/messages` — Convex only (Appwrite hard-cut). */
export default function MessagesPageSwitch() {
  return (
    <Suspense
      fallback={
        <div className="hub-page">
          <p className="hub-empty">Loading messages…</p>
        </div>
      }
    >
      <ConvexFriendsChatView />
    </Suspense>
  );
}
