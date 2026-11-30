import type { Metadata } from "next";
import ProfileUsernameClient from "../../../components/ProfileUsernameClient";

type Props = {
  params: Promise<{ username: string }>;
};

/**
 * Static export (`output: "export"`) requires generateStaticParams.
 * Real usernames resolve client-side from the URL; Cloudflare `_redirects`
 * serves this shell for `/profile/*` (see public/_redirects).
 */
export function generateStaticParams() {
  return [{ username: "_" }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  if (!username || username === "_") {
    return {
      title: "Profile · Vexis",
      description: "Vexis gamer profile",
    };
  }
  return {
    title: `@${username} · Vexis`,
    description: `Vexis profile for @${username}`,
  };
}

export default async function PublicProfilePage({ params }: Props) {
  const { username } = await params;
  return <ProfileUsernameClient initialUsername={username} />;
}
