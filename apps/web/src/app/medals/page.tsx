import type { Metadata } from "next";
import MedalsHubView from "../../components/MedalsHubView";

export const metadata: Metadata = {
  title: "Medals & VX · Vexis",
  description:
    "Browse Vexis Medal tiers, the full catalog, and the VX leaderboard — synced through Appwrite.",
  openGraph: {
    title: "Medals & VX · Vexis",
    description:
      "Earn Medals, bank VX, climb Sync Level. Catalog + leaderboard on the companion.",
    images: [{ url: "/brand/icon-512.png" }],
  },
};

export default function MedalsPage() {
  return <MedalsHubView />;
}
