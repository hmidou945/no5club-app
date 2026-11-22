import type { Metadata } from "next";

import { AdminClient } from "./AdminClient";

export const metadata: Metadata = {
  title: "Nº5 CLUB - Admin",
  description: "Secure admin dashboard for Nº5 CLUB submissions.",
  icons: {
    icon: [{ url: "/n5club-admin-official.png", sizes: "64x64", type: "image/png" }],
    apple: "/n5club-apple-touch-icon.png?v=5",
  },
};

export default function AdminPage() {
  return <AdminClient />;
}
