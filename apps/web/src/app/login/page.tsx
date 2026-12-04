import type { Metadata } from "next";
import AuthPages from "../../components/AuthPages";

export const metadata: Metadata = {
  title: "Sign in · Vexis",
  description: "Sign in to your Vexis account (Convex username + password).",
  openGraph: {
    title: "Sign in · Vexis",
    description: "Open your profile, Medals, and friends on Convex.",
    images: [{ url: "/brand/icon-512.png" }],
  },
};

export default function LoginPage() {
  return <AuthPages mode="login" />;
}
