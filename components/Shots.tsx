"use client";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { layOut, type Shot, type Spot } from "@/lib/gallery";
import { small, src, srcSet } from "@/lib/sizes";

/** One photo. It is a plain link to the big picture, so it still works before the page is ready. */
export function ShotLink({ x, at, eager = false }: { x: Shot; at?: Spot; eager?: boolean }) {
  const sizes = at ? `(max-width: 860px) ${Math.ceil(at.m * 100)}vw, ${Math.ceil(at.d * 71)}rem` : "100vw";
  return (
    <figure style={at && { "--r": x.width / x.height, "--d": at.d, "--dg": at.dg, "--m": at.m, "--mg": at.mg, "--w": `${x.width}px` } as CSSProperties}>
      <a href={src(x.file)} data-shot={x.file}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src(x.file)} srcSet={srcSet(x.file, x.width)} sizes={sizes} width={x.width} height={x.height} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} alt={x.alt} />
      </a>
      <figcaption>{x.caption}</figcaption>
    </figure>
  );
}

/** Photos in rows that fill the width exactly. */
export const Rows = ({ list }: { list: Shot[] }) => <div className="shots">{layOut(list).map((at) => <ShotLink key={at.x.file} x={at.x} at={at} />)}</div>;

/** Opens any photo inside it over the whole screen, with the ones before and after. */
export default function Shots({ list, children }: { list: Shot[]; children: ReactNode }) {
  const [at, setAt] = useState<number | null>(null);
  const box = useRef<HTMLDialogElement>(null), from = useRef<[number, number] | null>(null), shut = useRef<HTMLButtonElement>(null);
  const wrap = useRef<HTMLDivElement>(null), pushed = useRef(false), last = useRef("");
  const x = at === null ? null : list[at];
  if (x) last.current = x.file;
  const step = (d: number) => setAt((n) => (n === null ? n : (n + d + list.length) % list.length));
  useEffect(() => { if (x && !box.current?.open) { box.current?.showModal(); shut.current?.focus(); } }, [x]);

  // The phone's Back button should close the photo, not leave the page. So opening one adds a step to the
  // history, and closing it any other way takes that step out again.
  useEffect(() => {
    const back = () => {
      if (box.current?.open) { pushed.current = false; box.current.close(); }
      if (last.current) requestAnimationFrame(() => land());
    };
    // Return to the photo that was showing, which may not be the one that was opened.
    const land = () => {
      const a = wrap.current?.querySelector<HTMLElement>(`[data-shot="${last.current}"]`);
      last.current = "";
      a?.focus({ preventScroll: true }); a?.scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  const closed = () => { setAt(null); if (pushed.current) { pushed.current = false; window.history.back(); } };

  const open = (e: MouseEvent) => {
    const a = (e.target as Element).closest<HTMLElement>("a[data-shot]");
    // Leave "open in a new tab" to the browser.
    if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const i = list.findIndex((s) => s.file === a.dataset.shot);
    if (i < 0) return;
    e.preventDefault(); setAt(i);
    window.history.pushState(null, ""); pushed.current = true;
  };
  return (
    <div onClick={open} ref={wrap}>
      {children}
      <dialog ref={box} className="viewer" aria-label="Photo viewer" aria-describedby="shot-text" onClose={closed}
        onClick={(e) => { if (!(e.target as Element).closest("button, img, p")) box.current?.close(); }}
        onKeyDown={(e) => { if (e.altKey || e.metaKey || e.ctrlKey) return; if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); }}
        onTouchStart={(e) => { from.current = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }}
        onTouchMove={(e) => { if (e.touches.length > 1) from.current = null; }}
        onTouchEnd={(e) => { if (!from.current) return; const t = e.changedTouches[0], d = t.clientX - from.current[0], v = t.clientY - from.current[1]; if (Math.abs(d) > 50 && Math.abs(d) > 1.5 * Math.abs(v) && (window.visualViewport?.scale ?? 1) < 1.05) step(d < 0 ? 1 : -1); }}>
        {x && (<>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <div className="framed"><img key={x.file} src={`${src(x.file)}?full`} width={x.width} height={x.height} alt={x.alt} style={{ "--r": x.width / x.height, "--w": `${x.width}px`, backgroundImage: `url(${small(x.file)})` } as CSSProperties} /></div>
          <p id="shot-text" aria-live="polite" aria-atomic="true">{x.caption}<span className="sr">. {x.alt}.</span><small>{x.place && `${x.place}. `}Photo: Ayaan Patel. {at! + 1} of {list.length}</small></p>
          <div className="keys">
            <button onClick={() => step(-1)} aria-label="Previous photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
            <button onClick={() => box.current?.close()} ref={shut}>Close</button>
            <button onClick={() => step(1)} aria-label="Next photo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
          </div>
        </>)}
      </dialog>
    </div>
  );
}
