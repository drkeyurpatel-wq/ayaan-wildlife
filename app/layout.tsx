import type { Metadata, Viewport } from "next";
import { Anek_Latin } from "next/font/google";
import Link from "next/link";
import Logo from "@/components/Logo";
import { LookSwitch, Nav } from "@/components/Nav";
import PageSlot from "@/components/PageSlot";
import SwRegister from "@/components/SwRegister";
import { SITE } from "@/lib/site";
import "./globals.css";

// One family with a width axis: narrow for names, normal for reading. Made in Mumbai by
// Ek Type, with matching Gujarati and Devanagari for when the guide is translated.
const anek = Anek_Latin({ subsets: ["latin"], axes: ["wdth"], variable: "--font", display: "swap" });

const title = "Wild India: when and where to see India's wildlife";
const description = "A map of India's national parks and sanctuaries. See which are open and at their best this month, what lives there, and how to book, get there and stay.";
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: title, template: "%s | Wild India" },
  description, manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192" }], apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Wild India", statusBarStyle: "black" },
  openGraph: { type: "website", siteName: "Wild India", title, description, images: [{ url: "/og.png", width: 1200, height: 630, alt: "Map of India marked with animal tracks" }] },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#2b1d12", width: "device-width", initialScale: 1, viewportFit: "cover" };

// Runs before the page is drawn so the night colours never flash.
const look = `try{if(localStorage.getItem("wild-look")==="night"){document.documentElement.dataset.theme="night"}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={anek.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: look }} /></head>
      <body>
        <a className="skip" href="#content">Skip to content</a>
        <header className="bar">
          <Link href="/" className="brand"><Logo /></Link>
          <Nav place="top" />
          <Link href="/about" className="about-link" prefetch={false}>About</Link>
          <LookSwitch />
        </header>
        <div id="content" tabIndex={-1}><PageSlot>{children}</PageSlot></div>
        <Nav place="tabs" />
        <SwRegister />
      </body>
    </html>
  );
}
