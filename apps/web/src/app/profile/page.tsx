import type { Metadata } from "next";
import ProfilePageSwitch from "../../components/ProfilePageSwitch";

export const metadata: Metadata = {
  title: "Profile · Vexis",
  description: "Your Vexis gamer profile — Medals, VX, Sync Level, and friends.",
};

export default function ProfilePage() {
  return <ProfilePageSwitch />;
}
