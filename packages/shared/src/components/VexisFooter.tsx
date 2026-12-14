import type { CSSProperties } from "react";
import { VexisLogo, type VexisLogoVariant } from "./VexisLogo";

export type VexisFooterVariant = "light" | "dark";

export type VexisFooterProps = {
  /** Light surfaces or Obsidian chrome (sitewide companion footer uses dark). */
  variant?: VexisFooterVariant;
  /** Desktop release string, e.g. `0.2.7` — shown as `v0.2.7 • Windows 10/11`. */
  version: string;
  /** Windows download CTA (NSIS). */
  downloadHref: string;
  /** When true, ACCOUNT shows Profile / My Medals (no Sign in / Sign up). Download stays under Platform. */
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

function platformLinks(
  downloadHref: string,
  signedIn: boolean,
): FooterLink[] {
  const links: FooterLink[] = [
    { label: "Features", href: "/#features" },
  ];
  // Medals + Multiplayer hubs are signed-in only (Free-tier auth gate).
  if (signedIn) {
    links.push({ label: "Medals & VX", href: "/medals" });
    links.push({ label: "Multiplayer", href: "/multiplayer" });
  }
  links.push(
    { label: "Setup Guide", href: "/setup" },
    { label: "Updates", href: "/updates" },
    { label: "Download", href: downloadHref, external: true },
  );
  return links;
}

function accountLinks(signedIn: boolean): FooterLink[] {
  // Download / Get Vexis lives under Platform only — avoid duplicate CTAs.
  // Profile / My Medals are signed-in only (Free-tier auth gate).
  if (signedIn) {
    return [
      { label: "Profile", href: "/profile" },
      { label: "My Medals", href: "/medals" },
    ];
  }
  return [
    { label: "Sign in", href: "/login" },
    { label: "Sign up", href: "/signup" },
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
  const platform = platformLinks(downloadHref, signedIn);
  const account = accountLinks(signedIn);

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
            {`© ${year} Vexis. Bring-your-own retro backups or install free licensed homebrew from the Vexis Store — no copyrighted ROMs or BIOS bundled.` /* pragma: allowlist secret */}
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
