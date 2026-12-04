import type { Metadata } from "next";
import ConvexAdminView from "../../components/ConvexAdminView";

export const metadata: Metadata = {
  title: "Admin · Vexis",
  description: "Owner tools — mint and list one-use signup invite codes.",
  openGraph: {
    title: "Admin · Vexis",
    description: "Owner tools — mint and list one-use signup invite codes.",
    images: [{ url: "/brand/icon-512.png" }],
  },
};

export default function AdminPage() {
  return <ConvexAdminView />;
}
