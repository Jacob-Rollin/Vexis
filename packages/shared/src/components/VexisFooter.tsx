import type { CSSProperties } from "react";
import { VexisLogo, type VexisLogoVariant } from "./VexisLogo";

export type VexisFooterVariant = "light" | "dark";

export type VexisFooterProps = {
  /** Light surfaces (landing) or Obsidian (profile / updates / legal). */
  variant?: VexisFooterVariant;
  /** Desktop release string, e.g. `0.2.7` — shown as `v0.2.7 • Windows 10/11`. */
  version: string;
  /** Windows download CTA (NSIS). */
  downloadHref: string;
  /** When true, ACCOUNT shows Profile / My Medals / Get Vexis (no Sign in / Sign up). */
  signedIn?: boolean;
  /** Copyright year (default 2026). */
  year?: number;
  /** Optional anchor id (e.g. landing `#legal`). */
  id?: string;
  className?: string;
  style?: CSSProperties;
};

const TAGLINE = "Every classic console. One living-room OS.";

type FooterLink = { label: string; href: string; external?: boolean };

function platformLinks(downloadHref: string): FooterLink[] {
  return [
    { label: "Features", href: "/#features" },
    { label: "Medals & VX", href: "/medals" },
    { label: "Multiplayer", href: "/multiplayer" },
    { label: "Setup Guide", href: "/setup" },
    { label: "Updates", href: "/updates" },
    { label: "Download", href: downloadHref, external: true },
  ];
}

function accountLinks(
  downloadHref: string,
  signedIn: boolean,
): FooterLink[] {
  if (signedIn) {
    return [
      { label: "Profile", href: "/profile" },
      { label: "My Medals", href: "/medals" },
      { label: "Get Vexis", href: downloadHref, external: true },
    ];
  }
  return [
    { label: "Profile", href: "/profile" },
    { label: "Sign in", href: "/login" },
    { label: "Sign up", href: "/signup" },
    { label: "Get Vexis", href: downloadHref, external: true },
  ];
}

const LEGAL_LINKS: FooterLink[] = [
  { label: "Terms", href: "/terms" },
  { label: "Privacy", href: "/privacy" },
  { label: "Legal", href: "/legal" },
];

/**
 * Multi-column companion footer — brand + Platform / Account / Legal + BYO bar.
 * Logo is raster-only via `<VexisLogo />` (no SVG redraws).
 */
export function VexisFooter({
  variant = "light",
  version,
  downloadHref,
  signedIn = false,
  year = 2026,
  id,
  className = "",
  style,
}: VexisFooterProps) {
  const dark = variant === "dark";
  const logoVariant: VexisLogoVariant = dark ? "dark" : "light";
  const platform = platformLinks(downloadHref);
  const account = accountLinks(downloadHref, signedIn);

  return (
    <footer
      id={id}
      className={`vexis-footer vexis-footer--${variant} ${className}`.trim()}
      style={style}
      data-variant={variant}
    >
      <div className="vexis-footer-inner mx-auto max-w-7xl px-6 py-12">
        <div className="vexis-footer-grid">
          <div className="vexis-footer-brand">
            <a href="/" className="vexis-footer-brand-lockup" aria-label="Vexis home">
              <VexisLogo
                variant={logoVariant}
                layout="mark"
                size="sm"
                className="shrink-0"
              />
              <span className="vexis-footer-wordmark">Vexis</span>
            </a>
            <p className="vexis-footer-tagline">{TAGLINE}</p>
            <span className="vexis-footer-online" title="Service status">
              <span className="vexis-footer-online-dot" aria-hidden />
              Online
            </span>
          </div>

          <FooterColumn title="Platform" links={platform} />
          <FooterColumn title="Account" links={account} />
          <FooterColumn title="Legal" links={LEGAL_LINKS} />
        </div>
      </div>

      <div className="vexis-footer-bar border-t">
        <div className="vexis-footer-bar-inner mx-auto flex max-w-7xl flex-col gap-2 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="vexis-footer-copy">
            © {year} Vexis. Bring-your-own files only — no ROMs, ISOs, or BIOS
            bundled.
          </p>
          <p className="vexis-footer-meta">
            v{version} • Windows 10/11
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: FooterLink[];
}) {
  return (
    <div className="vexis-footer-col">
      <p className="vexis-footer-col-title">{title}</p>
      <ul className="vexis-footer-col-list">
        {links.map((link) => (
          <li key={`${title}-${link.label}`}>
            <a
              href={link.href}
              className="vexis-footer-link"
              {...(link.external
                ? { rel: "noopener noreferrer", target: "_blank" }
                : {})}
            >
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
