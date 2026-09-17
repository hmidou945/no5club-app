import type { Metadata } from "next";
import { N5ClubPlatform } from "./N5ClubPlatform";

export const metadata: Metadata = {
  title: "Nº5 CLUB - Member Platform",
  description: "Creator and business onboarding platform for Nº5 CLUB.",
};

export default function Home() {
  return <N5ClubPlatform />;
}
