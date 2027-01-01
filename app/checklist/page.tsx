import { Suspense } from "react";
import { allPlaces } from "@/components/journal/places";
import TickList from "@/components/journal/TickList";
import "../css/journal.css";

export const metadata = { title: "Tick lists of animals and birds", description: "A list of the animals and birds of every national park and sanctuary in India. Tick what you see, even with no signal.", alternates: { canonical: "/checklist" } };

/** The park is in the address, which is only known in the browser, so the heading stands in until then. */
export default function Checklist() {
  return <Suspense fallback={<main className="page ticks"><h1>Tick lists</h1><p className="lede">Opening the list</p></main>}><TickList parks={allPlaces()} /></Suspense>;
}
