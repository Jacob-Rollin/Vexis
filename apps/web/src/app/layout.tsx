import type { Metadata } from "next";
import { Outfit, Sora, IBM_Plex_Mono } from "next/font/google";
import "@retro-gaming/shared/theme/vexis-avatar.css";
import ConvexProviders from "../components/ConvexProviders";
import "./globals.css";

const display = Outfit({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-outfit",
  display: "swap",
});

const body = Sora({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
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
  metadataBase: new URL("https://vexis.pages.dev"),
  title: {
    default: "Vexis",
    template: "%s · Vexis",
  },
  description:
    "Every classic console. One living-room OS. Vexis for Windows — controller nav, couch co-op, VX Medals.",
  openGraph: {
    type: "website",
    siteName: "Vexis",
    title: "Vexis",
    description:
      "Every classic console. One living-room OS. Controller nav, couch co-op, Medals & VX.",
    images: [{ url: "/brand/icon-512.png", width: 512, height: 512, alt: "Vexis" }],
  },
  twitter: {
    card: "summary",
    title: "Vexis",
    description:
      "Every classic console. One living-room OS. Controller nav, couch co-op, Medals & VX.",
    images: ["/brand/icon-512.png"],
  },
  icons: {
    icon: [
      { url: "/brand/favicon-32.png", type: "image/png", sizes: "32x32" },
      { url: "/brand/favicon-16.png", type: "image/png", sizes: "16x16" },
      { url: "/brand/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: [{ url: "/brand/icon-512.png", type: "image/png" }],
  },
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
      <body className="min-h-screen antialiased">
        <ConvexProviders>{children}</ConvexProviders>
      </body>
    </html>
  );
}
