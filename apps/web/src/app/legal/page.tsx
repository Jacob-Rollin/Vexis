import type { Metadata } from "next";
import LegalDocPage from "../../components/LegalDocPage";

export const metadata: Metadata = {
  title: "Legal Notice · Vexis",
  description:
    "Vexis legal notice — bring-your-own files policy, trademarks, and related policies.",
};

export default function LegalPage() {
  return <LegalDocPage kind="legal" />;
}
