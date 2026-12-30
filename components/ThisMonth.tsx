"use client";
import { useEffect, useState } from "react";
import { MONTHS_LONG, monthList } from "@/lib/labels";
import { STATUS_LABEL, status } from "@/lib/season";

/** Worked out on the visitor's device, because the page itself is built ahead of time. */
export default function ThisMonth({ open_months, best_months }: { open_months: number[]; best_months: number[] }) {
  const [m, setM] = useState(0);
  useEffect(() => setM(new Date().getMonth() + 1), []);
  if (!m) return <>Best {monthList(best_months)}</>;
  const st = status({ open_months, best_months }, m);
  return <><b className={`say t-${st}`}>{MONTHS_LONG[m - 1]}: {STATUS_LABEL[st].toLowerCase()}</b>{st !== "best" && best_months.length > 0 && <small>Best {monthList(best_months)}</small>}</>;
}
