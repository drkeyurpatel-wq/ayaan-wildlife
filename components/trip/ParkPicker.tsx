"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { knownRank } from "@/lib/known";
import { say, status } from "@/lib/season";
import type { Place } from "@/lib/trip";
import { inHindi, plain as letters, sound } from "@/components/journal/find";

const MAX = 7;
const plain = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
/** Other names and everyday spellings. */
const ALSO: Record<string, string> = {
  ranthambore: "ranthambhore ranthambhor", sundarbans: "sunderbans sunderban sundarban", gir: "sasan gir forest gir national park", tadoba: "tadoba andhari taroba", bandhavgarh: "bandavgarh bandhavgad", "anamalai-tiger-reserve": "top slip topslip", anamalai: "top slip topslip",
  "great-himalayan": "ghnp", keoladeo: "bharatpur", corbett: "jim corbett", "little-rann-of-kutch": "wild ass lrk", velavadar: "blackbuck", "valley-of-flowers": "vof", hemis: "rumbak", changthang: "tso moriri korzok hanle", sariska: "sariskha", "nagarhole": "kabini rajiv gandhi",
};

/** Type a name, choose from the list. Works with a finger, a mouse or the arrow keys and Enter. */
export default function ParkPicker({ places, taken, month, onPick }: { places: Place[]; taken: string[]; month: number; onPick: (slug: string) => void }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const found = useMemo(() => search(places, text), [places, text]);
  const list = useRef<HTMLUListElement>(null);
  const show = open && text.trim().length > 0;
  // The list opens below the field, often below the edge of the screen or behind a phone's keyboard. Bring it into view.
  useEffect(() => {
    if (!show || !list.current || !input.current) return;
    const under = list.current.getBoundingClientRect().bottom + 76 - (window.visualViewport?.height ?? window.innerHeight), room = input.current.getBoundingClientRect().top - 100;
    if (under > 0 && room > 0) window.scrollBy(0, Math.min(under, room));
  }, [show, found.length]);
  useEffect(() => { // keep the chosen line in view when the list itself scrolls
    const box = list.current, line = box?.children[at] as HTMLElement | undefined;
    if (!show || !box || !line) return;
    if (line.offsetTop < box.scrollTop) box.scrollTop = line.offsetTop;
    else if (line.offsetTop + line.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = line.offsetTop + line.offsetHeight - box.clientHeight;
  }, [show, at]);
  const add = (p: Place) => {
    if (taken.includes(p.slug)) return;
    onPick(p.slug); setText(""); setOpen(false); setAt(0);
    input.current?.focus();
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); setOpen(true);
      if (found.length) setAt((n) => (n + (e.key === "ArrowDown" ? (show ? 1 : 0) : -1) + found.length) % found.length);
    } else if (e.key === "Enter" && show) { e.preventDefault(); if (found[at]) add(found[at]); }
    else if (e.key === "Escape" && show) { e.preventDefault(); setOpen(false); }
  };
  return (
    <div className="park-pick" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <label className="field"><span>Add a park</span>
        <input ref={input} type="text" role="combobox" aria-expanded={show} aria-controls="park-options" aria-autocomplete="list" aria-activedescendant={show && found[at] ? `option-${found[at].slug}` : undefined}
          placeholder="Type a name, such as Kanha" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
          value={text} onChange={(e) => { setText(e.target.value); setOpen(true); setAt(0); }} onFocus={() => setOpen(true)} onKeyDown={keys} />
      </label>
      <ul ref={list} id="park-options" role="listbox" aria-label="Parks that match" hidden={!show || !found.length}>
        {show && found.map((p, i) => {
          const has = taken.includes(p.slug);
          return (
            // The field keeps the focus, as a screen reader expects of a list like this. So the press must not take it away.
            <li key={p.slug} id={`option-${p.slug}`} role="option" aria-selected={i === at} aria-disabled={has || undefined} onPointerDown={(e) => e.preventDefault()} onClick={() => add(p)} onPointerMove={() => setAt(i)}>
              <span><b>{p.short}</b> {p.state}</span>
              <small className={`t-${p.town ? "any" : status(p, month)}`}>{has ? "Already in your trip" : p.town ? "A town to rest in" : say(p, month)}</small>
            </li>
          );
        })}
      </ul>
      {show && !found.length && <p className="none" role="status">No park or sanctuary matches. Check the spelling, or try the state.</p>}
    </div>
  );
}

/** Names that begin with what was typed come first, then names that have every word of it, then the state. Well-known parks lead each group.
    Spaces and hyphens do not matter: "nalsarovar" finds Nal Sarovar. */
function search(places: Place[], text: string): Place[] {
  // Hindi letters are turned into English ones first, and then compared loosely: काजीरंगा finds Kaziranga.
  const read = (s: string) => (inHindi(text) ? sound(letters(s)) : plain(s));
  const t = read(text), words = t.split(" ").filter((w) => w !== "and"), tight = t.replace(/ /g, "");
  if (!t) return [];
  const rank = (p: Place) => {
    const short = read(p.short), names = ` ${short} ${read(p.name)} ${read(ALSO[p.slug] ?? "")}`, all = `${names} ${read(p.state)}`;
    if (short.startsWith(t) || short.replace(/ /g, "").startsWith(tight)) return 0;
    if (words.every((w) => names.includes(` ${w}`))) return 1;
    if (tight.length > 2 && names.replace(/ /g, "").includes(tight)) return 2;
    return words.every((w) => all.includes(` ${w}`)) ? 3 : 9;
  };
  return places.map((p) => ({ p, n: rank(p) })).filter((x) => x.n < 9).sort((a, b) => a.n - b.n || knownRank(a.p.slug) - knownRank(b.p.slug) || a.p.short.localeCompare(b.p.short)).slice(0, MAX).map((x) => x.p);
}
