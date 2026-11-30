import type { CSSProperties, ReactNode } from "react";

export type LegalSection = {
  id: string;
  title: string;
  /** One or more paragraphs / rich blocks. */
  content: ReactNode;
};

export type LegalPageLayoutProps = {
  title: string;
  /** Short lead under the H1. */
  summary?: string;
  sections: LegalSection[];
  /** Shown under the title (default Nov 30, 2026). */
  effectiveDate?: string;
  className?: string;
  style?: CSSProperties;
};

const DEFAULT_EFFECTIVE = "November 30, 2026";

/**
 * Obsidian + Electric Indigo legal document shell with sticky TOC.
 * Compose with `<VexisFooter variant="dark" />` (or SiteChrome console tone).
 */
export function LegalPageLayout({
  title,
  summary,
  sections,
  effectiveDate = DEFAULT_EFFECTIVE,
  className = "",
  style,
}: LegalPageLayoutProps) {
  return (
    <div
      className={`legal-page ${className}`.trim()}
      style={style}
      data-theme="obsidian"
    >
      <div className="legal-page-inner">
        <header className="legal-page-hero">
          <p className="legal-page-kicker">Legal</p>
          <h1 className="legal-page-title">{title}</h1>
          <p className="legal-page-effective">
            Effective date: {effectiveDate}
          </p>
          {summary ? <p className="legal-page-summary">{summary}</p> : null}
        </header>

        <div className="legal-page-body">
          <nav className="legal-toc" aria-label="On this page">
            <p className="legal-toc-title">On this page</p>
            <ol className="legal-toc-list">
              {sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`} className="legal-toc-link">
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="legal-sections">
            {sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="legal-section"
              >
                <h2 className="legal-section-title">{section.title}</h2>
                <div className="legal-section-body">{section.content}</div>
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
