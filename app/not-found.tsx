import Link from "next/link";

export const metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <main className="page">
      <h1>No tracks here</h1>
      <p className="lede">This page does not exist, or the park has moved to a new address.</p>
      <p><Link className="btn" href="/">Find a park on the map</Link></p>
    </main>
  );
}
