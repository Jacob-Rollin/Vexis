import type { Metadata } from "next";
import ProfileView from "../../components/ProfileView";

export const metadata: Metadata = {
  title: "Profile · Vexis",
  description: "Your Vexis gamer profile — Medals, VX, Sync Level, and friends.",
};

export default function ProfilePage() {
  // Own gamer card — same ProfileView as /profile/[username].
  return <ProfileView isOwnProfile />;
}
