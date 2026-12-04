import type { Metadata } from "next";
import MultiplayerPageSwitch from "../../components/MultiplayerPageSwitch";

export const metadata: Metadata = {
  title: "Multiplayer · Vexis",
  description:
    "Couch co-op on Vexis — live Convex lobbies and party invites from the Windows console.",
  openGraph: {
    title: "Multiplayer · Vexis",
    description: "Presence, invites, and live lobbies synced through Convex.",
    images: [{ url: "/brand/icon-512.png" }],
  },
};

export default function MultiplayerPage() {
  return <MultiplayerPageSwitch />;
}
