"use client";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { layOut, type Shot, type Spot } from "@/lib/gallery";

const src = (f: string) => `/photos/${f}.webp`;
const set = (x: Shot) => (x.width > 480 ? `/photos/${x.file}-s.webp 480w, ${src(x.file)} ${x.width}w` : undefined);

/** One photo. It is a plain link to the big picture, so it still works before the page is ready. */
export function ShotLink({ x, at, eager = false }: { x: Shot; at?: Spot; eager?: boolean }) {
  const sizes = at ? `(max-width: 860px) ${Math.ceil(at.m * 100)}vw, ${Math.ceil(at.d * 71)}rem` : "100vw";
  return (
    <figure style={at && { "--r": x.width / x.height, "--d": at.d, "--dg": at.dg, "--m": at.m, "--mg": at.mg } as CSSProperties}>
      <a href={src(x.file)} data-shot={x.file}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src(x.file)} srcSet={set(x)} sizes={sizes} width={x.width} height={x.height} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} alt={x.alt} />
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
  const box = useRef<HTMLDialogElement>(null), from = useRef(0), shut = useRef<HTMLButtonElement>(null);
  const x = at === null ? null : list[at];
  const step = (d: number) => setAt((n) => (n === null ? n : (n + d + list.length) % list.length));
  useEffect(() => { if (x && !box.current?.open) { box.current?.showModal(); shut.current?.focus(); } }, [x]);

  const open = (e: MouseEvent) => {
    const a = (e.target as Element).closest<HTMLElement>("a[data-shot]");
    // Leave "open in a new tab" to the browser.
    if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const i = list.findIndex((s) => s.file === a.dataset.shot);
    if (i < 0) return;
    e.preventDefault(); setAt(i);
  };
  return (
    <div onClick={open}>
      {children}
      <dialog ref={box} className="viewer" aria-label="Photo viewer" aria-describedby="shot-text" onClose={() => setAt(null)}
        onClick={(e) => { if (!(e.target as Element).closest("button, img, p")) box.current?.close(); }}
        onKeyDown={(e) => { if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); }}
        onTouchStart={(e) => { from.current = e.touches.length === 1 ? e.touches[0].clientX : NaN; }}
        onTouchMove={(e) => { if (e.touches.length > 1) from.current = NaN; }}
        onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - from.current; if (Math.abs(d) > 50 && (window.visualViewport?.scale ?? 1) < 1.05) step(d < 0 ? 1 : -1); }}>
        {x && (<>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <div className="framed"><img key={x.file} src={src(x.file)} width={x.width} height={x.height} alt={x.alt} style={{ "--r": x.width / x.height, "--w": `${x.width}px`, backgroundImage: `url(/photos/${x.file}-s.webp)` } as CSSProperties} /></div>
          <p id="shot-text" aria-live="polite" aria-atomic="true">{x.caption}<span className="sr">. {x.alt}.</span><small>Photo: Ayaan Patel. {at! + 1} of {list.length}</small></p>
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
