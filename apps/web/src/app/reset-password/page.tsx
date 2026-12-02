import type { Metadata } from "next";
import { Suspense } from "react";
import ResetPasswordView from "../../components/ResetPasswordView";

export const metadata: Metadata = {
  title: "Reset password · Vexis",
  description: "Choose a new password for your Vexis account.",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="auth-page p-8 text-center">Loading…</div>}>
      <ResetPasswordView />
    </Suspense>
  );
}
