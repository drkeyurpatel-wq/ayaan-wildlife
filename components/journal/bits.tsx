"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Track from "@/components/Track";
import { MONTHS, MONTHS_LONG } from "@/lib/labels";
import type { Track as Print } from "@/lib/tracks";

/* ---------- Words ---------- */

const parts = (d: string) => d.split("-").map(Number);
/** 1 Jan 2027 */
export const dayMonthYear = (d: string) => { const [y, m, n] = parts(d); return `${n} ${MONTHS[m - 1]} ${y}`; };
/** 1 January 2027 */
export const longDay = (d: string) => { const [y, m, n] = parts(d); return `${n} ${MONTHS_LONG[m - 1]} ${y}`; };
export const weekday = (d: string) => { const [y, m, n] = parts(d); return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(y, m - 1, n).getDay()]; };
/** 14 to 16 December 2026, 30 December 2026 to 2 January 2027 */
export function span(from: string, to: string) {
  if (from === to) return longDay(from);
  const [y, m, n] = parts(from), [y2, m2] = parts(to);
  return `${n}${y === y2 && m === m2 ? "" : ` ${MONTHS_LONG[m - 1]}${y === y2 ? "" : ` ${y}`}`} to ${longDay(to)}`;
}
export const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

/* ---------- Pictures ---------- */

/** An address for a picture kept in the journal. It is given back when the picture leaves the screen. */
export function useBlobUrl(blob?: Blob | null) {
  const [url, setUrl] = useState<string>();
  useEffect(() => { if (!blob) { setUrl(undefined); return; } const u = URL.createObjectURL(blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [blob]);
  return url;
}
/** The visitor's own photo, else ours, else the animal's track. */
export function Face({ thumb, photo, track, alt = "" }: { thumb?: Blob; photo?: string; track: Print; alt?: string }) {
  const own = useBlobUrl(thumb), [lost, setLost] = useState(false);
  const src = own ?? (!thumb && photo && !lost ? `/photos/${photo}-s.webp` : undefined);
  return src ? <img className="face" src={src} alt={alt} loading={own ? undefined : "lazy"} decoding="async" onError={() => setLost(true)} /> : <span className="face"><Track kind={track} /></span>;
}

/* ---------- A window over the page ---------- */

/** Opens as soon as it is on the page. Esc, the phone's back button and the Close button all end in `onClose`.
    The strip with the Close button stays at the top while the rest scrolls under it. */
export function Dialog({ label, title, className = "", onClose, children }: { label: string; title: string; className?: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  // A layout effect closes it before it leaves the page, and that puts the focus back where it came from.
  useLayoutEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className={`sheet ${className}`} aria-label={label} onClose={(e) => { if (e.target === ref.current && !ref.current?.open) onClose(); }}>
      <div className="sheet-top"><h2 tabIndex={-1}>{title}</h2><button type="button" className="close" aria-label="Close" onClick={onClose}>×</button></div>
      {children}
    </dialog>
  );
}

/* ---------- Short messages ---------- */

interface Action { label: string; run: () => void }
/** `at` is the sighting the message is about: its row takes the focus when the thing that had it is gone. */
export interface Told { text: string; action?: Action; second?: Action; bad?: boolean; at?: string }

/** A deleted row takes the focus with it, and a keyboard would then start again from the top of the page. Give it a good place instead. */
function rescueFocus(...better: (HTMLElement | null | undefined)[]) {
  if (document.activeElement && document.activeElement !== document.body) return;
  const to = better.find(Boolean);
  if (to) to.focus(); else (document.querySelector<HTMLElement>("dialog[open] h2") ?? document.querySelector<HTMLElement>("main h1"))?.focus({ preventScroll: true });
}

/** One message at a time, above the menu. It waits while the keyboard or the mouse is on it, so nobody has to hurry to undo. */
export function useTold(): [(t: Told | null) => void, React.ReactNode] {
  const [told, setTold] = useState<(Told & { n: number }) | null>(null), [held, setHeld] = useState(false), n = useRef(0), act = useRef<HTMLButtonElement>(null);
  const tell = useCallback((t: Told | null) => { setHeld(false); setTold(t && { ...t, n: ++n.current }); }, []);
  useEffect(() => { if (!told || held) return; const t = setTimeout(() => setTold(null), told.action || told.bad ? 12000 : 5000); return () => clearTimeout(t); }, [told, held]);
  // The last one on the page is the one in the open window, if there is a window.
  useEffect(() => { if (told) rescueFocus(act.current, told.at ? [...document.querySelectorAll<HTMLElement>(`[data-id="${CSS.escape(told.at)}"]`)].pop() : null); }, [told]);
  return [tell, (
    <div className="told" role="status" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={(e) => setHeld(e.target.matches(":focus-visible"))} onBlur={() => setHeld(false)}>
      {told && <div key={told.n} className={told.bad ? "bad" : undefined}>
        <span>{told.text}</span>
        {[told.action, told.second].map((a, i) => a && <button key={a.label} ref={i ? undefined : act} type="button" onClick={() => { setTold(null); a.run(); }}>{a.label}</button>)}
        <button type="button" className="shut" aria-label="Close this message" onClick={() => { setTold(null); setTimeout(rescueFocus); }}>×</button>
      </div>}
    </div>
  )];
}

/** Animals, Birds, Others. */
export function Switch<K extends string>({ label, value, options, onPick }: { label: string; value: K; options: { key: K; label: string; sub?: string }[]; onPick: (k: K) => void }) {
  return (
    <div className="switch" role="group" aria-label={label}>
      {options.map((o) => <button key={o.key} type="button" aria-pressed={value === o.key} onClick={() => onPick(o.key)}>{o.label}{o.sub && <small>{o.sub}</small>}</button>)}
    </div>
  );
}
