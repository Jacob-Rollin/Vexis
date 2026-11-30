import type { Metadata } from "next";
import ProfileView from "../../../components/ProfileView";

type Props = {
  params: Promise<{ username: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return {
    title: `@${username} · Vexis`,
    description: `Vexis profile for @${username}`,
  };
}

export default async function PublicProfilePage({ params }: Props) {
  const { username } = await params;
  return <ProfileView username={username} />;
}
