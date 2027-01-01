import Planner from "@/components/Planner";
import { bookingKind } from "@/lib/booking";
import { allParks, shortOf } from "@/lib/parks";

export const metadata = { title: "Plan a safari trip", description: "Choose a park and a month to see if it is a good time, what to book first, and what to pack.", alternates: { canonical: "/plan" } };

export default function Plan() {
  const parks = allParks().filter((p) => p.access?.status !== "no_visits").map((p) => ({
    slug: p.slug, name: p.name, short: shortOf(p), state: p.state, lat: p.center.lat, lng: p.center.lng, forest_types: p.forest_types,
    open_months: p.season.open_months, best_months: p.season.best_months, no_official_closure: p.season.no_official_closure, partly_open: p.season.partly_open, closed_period: p.season.closed_period ?? null,
    weekly_closure: p.season.weekly_closure ?? null, birding_months: p.birds.best_birding_months,
    types: p.safari.types, slots: p.safari.slots, window: p.safari.advance_booking_window ?? null,
    booking_kind: bookingKind(p.safari.booking), booking_url: p.safari.booking.official_url ?? null, booking_note: p.safari.booking.note ?? null,
    gate: p.gates[0] ?? null, flagship: p.flagship_species, first_step: p.safari.first_step, stays: p.stays.premium.length + p.stays.budget.length + p.stays.homestay_or_government.length, access: p.access?.status, access_note: p.access?.note, alert: p.alert, alert_stop: p.alert_stop, wet_kit: p.wet_kit,
  })).sort((a, b) => a.short.localeCompare(b.short));
  return <Planner parks={parks} />;
}
