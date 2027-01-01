"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const LINKS = [
  { href: "/", label: "Map", d: "M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z" },
  { href: "/animals", label: "Animals", d: "M12 20c-3 0-5-1.500-5-3.800S9.300 12 12 12s5 1.900 5 4.200S15 20 12 20zM5 12.500v-1M9 7.500V5.500M15 7.500V5.500M19 12.500v-1" },
  { href: "/plan", label: "Trip", d: "M5 6.500h14V20H5zM5 10.500h14M9 4v4M15 4v4M9 15l2 2 4-4" },
  { href: "/journal", label: "Journal", d: "M6 3.500h12.500v17H6zM9.500 3.500v17M12.500 8.500h3M12.500 12h3M4 7h3M4 12h3M4 17h3" },
  { href: "/gallery", label: "Gallery", d: "M4 5.500h16v13H4zM4 16l5-5 4 4 2.500-2.500L20 17M15.500 9.500v.1" },
  { href: "/about", label: "About", d: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.500M12 7.500v.1" },
];

/** Pages that belong to a menu entry but live at another address. */
const ALSO: Record<string, string[]> = { "/plan": ["/trip"], "/journal": ["/checklist"] };

/** Five places fit along the bottom of a phone, so there "About" sits in the top bar instead. */
export function Nav({ place }: { place: "top" | "tabs" }) {
  const path = usePathname();
  const here = (h: string) => (h === "/" ? path === "/" || path.startsWith("/parks") : path.startsWith(h) || (ALSO[h] ?? []).some((x) => path.startsWith(x)));
  return (
    <nav className={place} aria-label={place === "top" ? "Main" : "Main, bottom of screen"}>
      {LINKS.filter((l) => place === "top" || l.href !== "/about").map((l) => (
        <Link key={l.href} href={l.href} prefetch={false} aria-current={here(l.href) ? "page" : undefined}
          onClick={() => { if (l.href === "/" && path === "/") window.dispatchEvent(new Event("wild-reset")); }}>
          {place === "tabs" && <svg viewBox="0 0 24 24" aria-hidden="true"><path d={l.d} /></svg>}
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

const BAR = { day: "#2b1d12", night: "#0a1720" };
export function LookSwitch() {
  const [night, setNight] = useState(false);
  useEffect(() => {
    const on = document.documentElement.dataset.theme === "night"; setNight(on);
    // The colour of the phone's own bar at the top. The page arrives with the day colour.
    if (on) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR.night);
  }, []);
  const flip = () => {
    const next = night ? "day" : "night";
    document.documentElement.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[next]);
    try { localStorage.setItem("wild-look", next); } catch {}
    setNight(!night);
  };
  return (
    <button className="look" onClick={flip} aria-label={night ? "Day colours: switch to them" : "Night colours: switch to them"}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={night ? "M12 16.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400" : "M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"} /></svg>
      {night ? "Day" : "Night"}
    </button>
  );
}
