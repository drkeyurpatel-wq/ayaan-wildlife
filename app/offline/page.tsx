import Link from "next/link";

export const metadata = { title: "Not saved on this device", robots: { index: false } };
export default function Offline() {
  return (
    <main className="page">
      <h1>This guide is not saved here</h1>
      <p className="lede">You are offline, and this page was not saved on this device. Guides you have opened before, or saved from the map page, still open.</p>
      <p><Link className="btn" href="/">Go to the map</Link></p>
    </main>
  );
}
