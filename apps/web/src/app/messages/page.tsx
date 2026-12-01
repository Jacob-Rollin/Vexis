import type { Metadata } from "next";
import { Suspense } from "react";
import FriendsChatView from "../../components/FriendsChatView";

export const metadata: Metadata = {
  title: "Messages · Vexis",
  description:
    "Read and send friend DMs on web and mobile — same Appwrite messages as the Windows console.",
  openGraph: {
    title: "Messages · Vexis",
    description: "Friend chat synced through Appwrite on web, mobile, and desktop.",
    images: [{ url: "/brand/icon-512.png" }],
  },
};

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="hub-page">
          <p className="hub-empty">Loading messages…</p>
        </div>
      }
    >
      <FriendsChatView />
    </Suspense>
  );
}
