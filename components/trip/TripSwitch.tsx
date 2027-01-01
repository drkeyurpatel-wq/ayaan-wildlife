import Link from "next/link";
import "@/app/css/trip.css";

/** The two kinds of plan. Shown at the top of both pages. */
export default function TripSwitch({ here }: { here: "one" | "several" }) {
  return (
    <nav className="trip-switch" aria-label="Kind of trip">
      <Link href="/plan" prefetch={false} aria-current={here === "one" ? "page" : undefined}>One park</Link>
      <Link href="/trip" prefetch={false} aria-current={here === "several" ? "page" : undefined}>Several parks</Link>
    </nav>
  );
}
