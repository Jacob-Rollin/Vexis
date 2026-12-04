import type { Metadata } from "next";
import MessagesPageSwitch from "../../components/MessagesPageSwitch";

export const metadata: Metadata = {
  title: "Messages · Vexis",
  description:
    "Read and send friend DMs on web and mobile — same threads as the Windows console.",
  openGraph: {
    title: "Messages · Vexis",
    description: "Friend chat synced through Convex on web, mobile, and desktop.",
    images: [{ url: "/brand/icon-512.png" }],
  },
};

export default function MessagesPage() {
  return <MessagesPageSwitch />;
}
