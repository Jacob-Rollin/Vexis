import type { Metadata } from "next";
import UpdatesView from "../../components/UpdatesView";

export const metadata: Metadata = {
  title: "System Software Updates · Vexis",
  description:
    "Vexis OS System Software release notes — latest updates for the Windows console.",
};

export default function UpdatesPage() {
  return <UpdatesView />;
}
