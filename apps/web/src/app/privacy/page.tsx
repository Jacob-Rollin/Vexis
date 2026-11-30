import type { Metadata } from "next";
import LegalDocPage from "../../components/LegalDocPage";

export const metadata: Metadata = {
  title: "Privacy Policy · Vexis",
  description:
    "Vexis Privacy Policy — Appwrite Auth/DB/Storage, Cloudflare hosting, optional integrations, and P2P WebRTC.",
};

export default function PrivacyPage() {
  return <LegalDocPage kind="privacy" />;
}
