import type { Metadata } from "next";
import MedalsPageSwitch from "../../components/MedalsPageSwitch";

export const metadata: Metadata = {
  title: "Medals & VX · Vexis",
  description:
    "Browse Vexis Medal tiers, the full catalog, and unlocks — Convex-backed after cutover.",
  openGraph: {
    title: "Medals & VX · Vexis",
    description:
      "Earn Medals, bank VX, climb Sync Level. Catalog + unlocks on the companion.",
    images: [{ url: "/brand/icon-512.png" }],
  },
};

export default function MedalsPage() {
  return <MedalsPageSwitch />;
}
