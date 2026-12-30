import { MONTHS, monthList } from "@/lib/labels";
import { status } from "@/lib/season";

/** Twelve small bars, January to December, showing when a park is open and at its best. */
export default function YearStrip({ park, month = 0 }: { park: { open_months: number[]; best_months: number[] }; month?: number }) {
  const label = park.open_months.length || park.best_months.length ? `Best ${monthList(park.best_months)}. Open ${monthList(park.open_months)}.` : "Season dates not confirmed.";
  return (
    <span className="strip" role="img" aria-label={label}>
      {MONTHS.map((m, i) => <i key={m} className={`s-${status(park, i + 1)}${month === i + 1 ? " now" : ""}`} />)}
    </span>
  );
}
