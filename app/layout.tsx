import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import Link from "next/link";
import SwRegister from "@/components/SwRegister";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const body = Instrument_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Wild India — a map of India's parks and sanctuaries", template: "%s — Wild India" },
  description: "Find India's national parks and wildlife sanctuaries by state, forest, animal and season, with safari timings, prices, official booking links and how to get there.",
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { themeColor: "#1f4a3a", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <header className="top">
          <Link href="/" className="brand">
            <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><path d="M16 2c5 6 9 10 9 16a9 9 0 0 1-18 0c0-6 4-10 9-16z" fill="#e9a23b"/><path d="M16 12v14M16 18l-4-3M16 21l4-3" stroke="#14261f" strokeWidth="1.6" fill="none" strokeLinecap="round"/></svg>
            <span>Wild India</span>
          </Link>
          <nav aria-label="Main">
            <Link href="/">Map</Link>
            <Link href="/animals">Find an animal</Link>
            <Link href="/plan">Plan a trip</Link>
            <Link href="/about">About the data</Link>
          </nav>
        </header>
        {children}
        <SwRegister />
      </body>
    </html>
  );
}
