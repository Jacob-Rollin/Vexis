import type { Metadata } from "next";
import SetupGuideView from "../../components/SetupGuideView";

export const metadata: Metadata = {
  title: "Setup Guide · Vexis",
  description:
    "Get Vexis for Windows ready in about five minutes — download, sign in, link your emulator, add your library.",
  openGraph: {
    title: "Setup Guide · Vexis",
    description: "Living-room ready in about five minutes.",
    images: [{ url: "/brand/icon-512.png" }],
  },
};

export default function SetupPage() {
  return <SetupGuideView />;
}
