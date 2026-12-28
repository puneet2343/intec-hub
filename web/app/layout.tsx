import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const figtree = localFont({ src: "./fonts/figtree.woff2", weight: "300 900", display: "swap", variable: "--font-figtree" });

export const metadata: Metadata = {
  title: { default: "Intec Hub (concept)", template: "%s | Intec Hub (concept)" },
  description: "Concept project by Puneet Shukla, not an official Intec Select site.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#E8ECFB", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" className={figtree.variable}>
      <body className="liquid antialiased">{children}</body>
    </html>
  );
}
