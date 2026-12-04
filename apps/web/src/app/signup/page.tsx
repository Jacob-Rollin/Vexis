import type { Metadata } from "next";
import AuthPages from "../../components/AuthPages";

export const metadata: Metadata = {
  title: "Sign up · Vexis",
  description:
    "Create a fresh Vexis account (Convex) — pick a starter avatar and sync Medals to the Windows console.",
  openGraph: {
    title: "Join Vexis",
    description: "Starter avatar picker + Convex profile in one step.",
    images: [{ url: "/brand/icon-512.png" }],
  },
};

export default function SignupPage() {
  return <AuthPages mode="signup" />;
}
