import type { Metadata } from "next";

import { AdminClient } from "./AdminClient";

export const metadata: Metadata = {
  title: "Nº5 CLUB - Admin",
  description: "Secure admin dashboard for Nº5 CLUB submissions.",
  icons: {
    icon: [
      { url: "/n5club-admin-mark-32.png", sizes: "32x32", type: "image/png" },
      { url: "/n5club-admin-mark-64.png", sizes: "64x64", type: "image/png" },
    ],
    shortcut: "/n5club-admin-mark-32.png",
    apple: [{ url: "/n5club-admin-mark-180.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function AdminPage() {
  return <AdminClient />;
}
