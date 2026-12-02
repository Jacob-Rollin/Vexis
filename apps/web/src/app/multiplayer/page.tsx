import type { Metadata } from "next";
import MultiplayerHubView from "../../components/MultiplayerHubView";

export const metadata: Metadata = {
  title: "Multiplayer · Vexis",
  description:
    "Couch co-op on Vexis — three-step flow and live Appwrite lobbies from the Windows console.",
  openGraph: {
    title: "Multiplayer · Vexis",
    description: "Presence, invites, and live lobbies synced through Appwrite.",
    images: [{ url: "/brand/icon-512.png" }],
  },
};

export default function MultiplayerPage() {
  return <MultiplayerHubView />;
}
