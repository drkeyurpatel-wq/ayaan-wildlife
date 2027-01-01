"use client";
import { useEffect, useRef, useState } from "react";
import "@/app/css/near.css";
import { CITIES, distanceKm, whereAmI, type Spot } from "@/lib/geo";

/** The place distances are measured from. The key goes in the address: "me" says only that Near me is on, never where. */
export interface Origin { key: string; spot: Spot; city: string | null }
type Trouble = "denied" | "unavailable" | "unsupported" | "far";

// The phone's position is kept for this visit only, so that Back works. It is gone when the tab is closed.
const HERE = "wild-near";
const FAR = 1000; // km. Further than this from every park, a list by distance says nothing useful.

const TROUBLE: Record<Trouble, string> = {
  denied: "Your device did not share where you are. To allow it, turn on Location for this site in its settings, then tap Near me again. Or choose a city here.",
  unavailable: "Your device could not work out where it is. Check that Location is turned on, then tap Near me again. Or choose a city here.",
  unsupported: "This browser cannot say where you are, so choose a city here instead.",
  far: "You are a long way from every park in this guide, so choose the city you will start from.",
};

const keyOf = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, "-").replace(/-$/, "");
const fromCity = (key: string | null): Origin | null => {
  const c = CITIES.find((x) => keyOf(x.name) === key);
  return c ? { key: keyOf(c.name), spot: { lat: c.lat, lng: c.lng }, city: c.name.replace(/ \(.*/, "") } : null;
};
const me = (spot: Spot): Origin => ({ key: "me", spot, city: null });

/** Distances shown to people are rounded: they are only a guide. */
export function away(km: number) {
  const step = km < 20 ? 1 : km < 100 ? 5 : 10;
  return `about ${Math.max(1, Math.round(km / step) * step).toLocaleString("en-IN")} km`;
}

/** The list is cut into these groups. Inside a group, places that are open come before places that are not. */
const BANDS: [number, string][] = [[100, "Within 100 km"], [200, "100 to 200 km"], [300, "200 to 300 km"], [500, "300 to 500 km"], [1000, "500 to 1,000 km"], [Infinity, "More than 1,000 km"]];
export const bandOf = (km: number) => BANDS.findIndex(([end]) => km < end);
export const bandName = (i: number) => BANDS[i][1];

/** Everything about where to measure from: asking the phone, choosing a city, and turning it off. */
export function useNearMe(places: Spot[]) {
  const [from, setFrom] = useState<Origin | null>(null);
  const [asking, setAsking] = useState(false);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const turn = useRef(0); // so that a late answer does not undo a newer choice
  useEffect(() => () => { turn.current++; }, []);

  const use = (next: Origin | null) => {
    turn.current++;
    setAsking(false); setTrouble(null); setFrom(next);
    try { if (next?.key === "me") sessionStorage.setItem(HERE, JSON.stringify(next.spot)); else sessionStorage.removeItem(HERE); } catch {}
  };
  const ask = async () => {
    const mine = ++turn.current;
    setTrouble(null); setAsking(true);
    const answer = await whereAmI();
    if (mine !== turn.current) return;
    if (!answer.ok) { setAsking(false); setTrouble(answer.why); return; }
    // To about a kilometre. That is plenty here, and there is no need to hold on to more.
    const spot = { lat: Math.round(answer.spot.lat * 100) / 100, lng: Math.round(answer.spot.lng * 100) / 100 };
    if (places.every((p) => distanceKm(spot, p) > FAR)) { setAsking(false); setTrouble("far"); return; }
    use(me(spot));
  };
  /** After Back, a reload, or a shared link. A shared "me" has no position with it, so the list opens as usual. */
  const restore = (key: string | null) => {
    if (key !== "me") { setFrom(fromCity(key)); return; }
    try { const s = JSON.parse(sessionStorage.getItem(HERE) || "null"); if (Number.isFinite(s?.lat) && Number.isFinite(s?.lng)) setFrom(me(s)); } catch {}
  };
  return {
    from, asking, trouble, restore,
    tap: () => { if (from) use(null); else if (!asking) ask(); },
    choose: (key: string) => { if (key === "me") ask(); else if (key) use(fromCity(key)); },
    stop: () => use(null),
  };
}
type Near = ReturnType<typeof useNearMe>;

/** The same button twice: with its words beside the search box, and as a picture on the map. */
export function NearButton({ near, onMap = false }: { near: Near; onMap?: boolean }) {
  return (
    <button className={`${onMap ? "near-map" : "btn quiet near-btn"}${near.asking ? " busy" : ""}`} aria-pressed={!!near.from} aria-label={onMap ? "Near me, on the map" : undefined} title={onMap ? "Near me" : undefined} onClick={near.tap}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.500a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM12 2v3.500M12 18.500V22M2 12h3.500M18.500 12H22" /><circle cx="12" cy="12" r="2.200" /></svg>
      {!onMap && "Near me"}
    </button>
  );
}

/** What is happening, and the choice of city. Empty until Near me is tapped. */
export function NearChoice({ near }: { near: Near }) {
  const box = useRef<HTMLDivElement>(null);
  const { from, asking, trouble } = near;
  // On a phone the button may be on the map, with this message out of sight below it.
  useEffect(() => { if (trouble) box.current?.scrollIntoView({ block: "nearest" }); }, [trouble]);
  return (
    <div className="near" ref={box}>
      <p className="near-say" role="status">{asking ? "Asking your device where you are. You can choose a city instead." : trouble ? TROUBLE[trouble] : ""}</p>
      {(from || asking || trouble) && (
        <div className="near-row">
          <label className="field"><span>Measure from</span>
            <select value={from?.key ?? ""} onChange={(e) => near.choose(e.target.value)}>
              {!from && <option value="">Choose a city</option>}
              {(from || !trouble) && <option value="me">Where you are</option>}
              {CITIES.map((c) => <option key={c.name} value={keyOf(c.name)}>{c.name === c.state ? c.name : `${c.name}, ${c.state}`}</option>)}
            </select>
          </label>
          <button className="btn quiet" onClick={near.stop}>{from ? "Stop" : "Not now"}</button>
        </div>
      )}
    </div>
  );
}
