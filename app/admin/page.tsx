import type { Metadata } from "next";

import { AdminClient } from "./AdminClient";

export const metadata: Metadata = {
  title: "Nº5 CLUB - Admin",
  description: "Secure admin dashboard for Nº5 CLUB submissions.",
};

export default function AdminPage() {
  return <AdminClient />;
}
