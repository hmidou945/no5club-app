import type { Metadata } from "next";

import { SalesPanelClient } from "./SalesPanelClient";

export const metadata: Metadata = {
  title: "Nº5 CLUB - Sales Panel",
  description: "Internal sales management panel for N°5 CLUB prospects and follow-ups.",
};

export default function SalesPage() {
  return <SalesPanelClient />;
}
