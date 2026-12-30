import Planner from "@/components/Planner";
import { allParks } from "@/lib/parks";

export const metadata = { title: "Plan a trip" };

export default function Plan() {
  const parks = allParks().map((p) => ({
    slug: p.slug, name: p.name, state: p.state, forest_types: p.forest_types,
    open_months: p.season.open_months, best_months: p.season.best_months, closed_period: p.season.closed_period ?? null,
    weekly_closure: p.season.weekly_closure ?? null, birding_months: p.birds.best_birding_months,
    types: p.safari.types, slots: p.safari.slots, window: p.safari.advance_booking_window ?? null,
    booking_url: p.safari.booking.official_url ?? null, booking_note: p.safari.booking.note ?? null,
    gate: p.gates[0] ?? null, flagship: p.flagship_species,
  }));
  return <Planner parks={parks} />;
}
