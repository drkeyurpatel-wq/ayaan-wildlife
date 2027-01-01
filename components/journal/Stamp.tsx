"use client";
import { useId, useMemo } from "react";
import { DATE_LINES, planStamp, rimBottom, rimTop, stampRings, type StampFor } from "@/lib/stamp";
import { TRACK_SVG } from "@/lib/tracks";
import { dayMonthYear } from "./bits";

const circle = (r: number, back = false) => (back ? `M100 ${100 - r}a${r} ${r} 0 1 0 0 ${2 * r}a${r} ${r} 0 1 0 0 ${-2 * r}` : `M100 ${100 + r}a${r} ${r} 0 1 1 0 ${-2 * r}a${r} ${r} 0 1 1 0 ${2 * r}`);

/** A park's round ink stamp: its name on the rim, its track in the middle and the day of the first visit.
    Without a date it is an empty outline, waiting to be earned. Put the park's name in the button or heading around it. */
export default function Stamp({ place, date, kinds, className = "" }: { place: StampFor; date?: string | null; kinds?: number; className?: string }) {
  const id = useId().replace(/[^\w-]/g, ""), plan = useMemo(() => planStamp(place), [place]);
  return (
    <svg className={`stamp ${date ? "inked" : "blank"} ${className}`} viewBox="0 0 200 200" aria-hidden="true" style={{ "--tilt": `${plan.tilt}deg`, "--stamp": `var(${plan.ink})` } as React.CSSProperties}>
      <defs>
        <path id={`${id}t`} d={circle(rimTop(plan.size))} /><path id={`${id}b`} d={circle(rimBottom(plan.small), true)} />
        {date && <mask id={`${id}w`} maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><path d="M0 0h200v200H0z" fill="#fff" />{plan.worn.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#000" />)}</mask>}
      </defs>
      <g mask={date ? `url(#${id}w)` : undefined}>
        <g dangerouslySetInnerHTML={{ __html: stampRings(plan) + (date ? DATE_LINES : "") }} />
        <text fontSize={plan.size}><textPath href={`#${id}t`} startOffset="50%">{plan.top}</textPath></text>
        {plan.bottom && <text fontSize={plan.small}><textPath href={`#${id}b`} startOffset="50%">{plan.bottom}</textPath></text>}
        <svg x={date ? 74 : 65} y={date ? 47 : 65} width={date ? 52 : 70} height={date ? 52 : 70} viewBox="0 0 24 24" dangerouslySetInnerHTML={{ __html: TRACK_SVG[place.track] }} />
        {date && <text x="100" y="127" fontSize="20">{dayMonthYear(date)}</text>}
        {date && !!kinds && <text x="100" y="152" fontSize="15">{kinds} {kinds === 1 ? "kind" : "kinds"}</text>}
      </g>
    </svg>
  );
}
