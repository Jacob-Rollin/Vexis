import type { Metadata } from "next";
import ProfileUsernameClient from "../../components/ProfileUsernameClient";

/**
 * Static HTML shell for public `/profile/{username}` URLs.
 *
 * Cloudflare Workers Assets rewrites `/profile/:username` → this page (200)
 * while keeping the browser URL. The shell must NOT live under
 * `/profile/:segment` — rewriting to `/profile/_.html` + default
 * `html_handling` 307s to `/profile/_`, which rematches the rewrite and
 * loops (Firefox: “The page isn’t redirecting properly”).
 */
export const metadata: Metadata = {
  title: "Profile · Vexis",
  description: "Vexis gamer profile",
};

export default function ProfileShellPage() {
  return <ProfileUsernameClient />;
}
