import type { Metadata } from "next";
import LegalDocPage from "../../components/LegalDocPage";

export const metadata: Metadata = {
  title: "Terms of Service · Vexis",
  description:
    "Vexis Terms of Service — bring-your-own files, accounts, and acceptable use.",
};

export default function TermsPage() {
  return <LegalDocPage kind="terms" />;
}
