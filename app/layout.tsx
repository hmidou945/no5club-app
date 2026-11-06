import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://n5club.ae"),
  title: "Nº5 CLUB - Member Platform",
  description: "Creator and business onboarding platform for Nº5 CLUB.",
  applicationName: "Nº5 CLUB",
  openGraph: {
    type: "website",
    siteName: "Nº5 CLUB",
    title: "Nº5 CLUB - Member Platform",
    description: "Creator and business onboarding platform for Nº5 CLUB.",
    images: [{ url: "/share-image-v1", width: 1200, height: 630, alt: "Nº5 CLUB" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Nº5 CLUB - Member Platform",
    description: "Creator and business onboarding platform for Nº5 CLUB.",
    images: ["/share-image-v1"],
  },
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.svg?v=4", type: "image/svg+xml" },
      { url: "/n5club-icon-192.png?v=4", sizes: "192x192", type: "image/png" },
      { url: "/n5club-icon-512.png?v=4", sizes: "512x512", type: "image/png" },
    ],
    shortcut: [{ url: "/favicon.svg?v=4", type: "image/svg+xml" }],
    apple: [{ url: "/n5club-apple-touch-icon.png?v=4", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    title: "Nº5 CLUB",
    capable: true,
    statusBarStyle: "default",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
        <footer className="privacy-footer"><a href="/privacy">Privacy Policy</a><a href="mailto:contact@n5club.ae">Privacy enquiries</a></footer>
      </body>
    </html>
  );
}
