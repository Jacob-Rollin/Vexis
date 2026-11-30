"use client";

import { LegalPageLayout } from "@retro-gaming/shared";
import SiteChrome from "./SiteChrome";
import {
  LEGAL_EFFECTIVE_DATE,
  LEGAL_NOTICE_SECTIONS,
  PRIVACY_SECTIONS,
  TERMS_SECTIONS,
} from "../lib/legal-content";

export type LegalDocKind = "terms" | "privacy" | "legal";

const DOCS: Record<
  LegalDocKind,
  { title: string; summary: string; sections: typeof TERMS_SECTIONS }
> = {
  terms: {
    title: "Terms of Service",
    summary:
      "Rules for using the Vexis companion site and Windows console app. Bring-your-own files only — no copyrighted ROMs or BIOS are provided by Vexis.",
    sections: TERMS_SECTIONS,
  },
  privacy: {
    title: "Privacy Policy",
    summary:
      "How Vexis handles account and social data. Backend is Appwrite Cloud (Auth, Databases, Storage) — not Supabase. Peer WebRTC media is not stored.",
    sections: PRIVACY_SECTIONS,
  },
  legal: {
    title: "Legal Notice",
    summary:
      "Copyright and product posture for Vexis. See Terms and Privacy for the full policies.",
    sections: LEGAL_NOTICE_SECTIONS,
  },
};

/** Obsidian legal shell + dark multi-col footer via SiteChrome. */
export default function LegalDocPage({ kind }: { kind: LegalDocKind }) {
  const doc = DOCS[kind];
  return (
    <SiteChrome active="none" tone="console">
      <LegalPageLayout
        title={doc.title}
        summary={doc.summary}
        sections={doc.sections}
        effectiveDate={LEGAL_EFFECTIVE_DATE}
      />
    </SiteChrome>
  );
}
