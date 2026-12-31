"use client";
import { useEffect, useState } from "react";
import { MONTHS_LONG, monthList } from "@/lib/labels";
import { STATUS_LABEL, status, type Season } from "@/lib/season";

/** Worked out on the visitor's device, because the page itself is built ahead of time. */
export default function ThisMonth({ season }: { season: Season }) {
  const { best_months } = season;
  const [m, setM] = useState(0);
  useEffect(() => setM(new Date().getMonth() + 1), []);
  if (!m) return <>Best {monthList(best_months)}</>;
  const st = status(season, m);
  return <><b className={`say t-${st}`}>{MONTHS_LONG[m - 1]}: {STATUS_LABEL[st].toLowerCase()}</b>{st === "part" && <small>Only {season.partly_open!.what}</small>}{st !== "best" && best_months.length > 0 && <small>Best {monthList(best_months)}</small>}</>;
}
