import type { Metadata } from "next";
import { Chakra_Petch, Sora, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const display = Chakra_Petch({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-chakra",
  display: "swap",
});

const body = Sora({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sora",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Retro Console OS",
  description:
    "Companion web app for the Retro Console OS — bring-your-own files only.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${body.variable} ${mono.variable}`}
    >
      <body
        className="min-h-screen antialiased"
        style={
          {
            "--console-font-display":
              "var(--font-chakra), 'Chakra Petch', sans-serif",
            "--console-font-body": "var(--font-sora), Sora, sans-serif",
            "--console-font-mono":
              "var(--font-plex-mono), 'IBM Plex Mono', monospace",
          } as React.CSSProperties
        }
      >
        {children}
      </body>
    </html>
  );
}
