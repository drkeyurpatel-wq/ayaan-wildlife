import { MONTHS, monthList } from "@/lib/labels";
import { say, status, type Season } from "@/lib/season";

/** Twelve small bars, January to December, showing when a park is open and at its best. */
export default function YearStrip({ park, month = 0 }: { park: Season; month?: number }) {
  const label = park.open_months.length || park.best_months.length ? `Best ${monthList(park.best_months)}. Open ${monthList(park.open_months)}.${park.partly_open ? ` Partly open ${monthList(park.partly_open.months)}.` : ""}` : `${say(park, 0) || "Season dates not confirmed"}.`;
  return (
    <span className="strip" role="img" aria-label={label}>
      {MONTHS.map((m, i) => <i key={m} className={`s-${status({ ...park, alert_stop: false }, i + 1)}${month === i + 1 ? " now" : ""}`} />)}
    </span>
  );
}
