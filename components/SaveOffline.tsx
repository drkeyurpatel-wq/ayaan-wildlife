"use client";
import { useEffect, useRef, useState } from "react";
import InstallButton from "./InstallButton";

const KEY = "wild-india-saved";

export default function SaveOffline({ slugs }: { slugs: string[] }) {
  const [say, setSay] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState("");
  const [here, setHere] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const total = slugs.length;

  /** If nothing arrives for a while, hand the button back. */
  const watch = (done = 0) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { setBusy(false); setSay(`The connection has stalled.${done ? ` ${done} of ${total} guides are safely saved.` : ""} Try again when it is stronger.`); }, 40000);
  };

  useEffect(() => {
    try { setSaved(localStorage.getItem(KEY) || ""); } catch {}
    // Phones clear saved pages when space runs short, so count what is really here.
    if ("caches" in window) countSaved().then(setHere).catch(() => {});
    if (!("serviceWorker" in navigator)) return;
    const on = (e: MessageEvent) => {
      const d = e.data;
      if (d?.type !== "save-progress") return;
      if (!d.end) { setBusy(true); setSay(`Saving ${d.done} of ${d.total}…`); watch(d.done); return; }
      clearTimeout(timer.current); setBusy(false);
      countSaved().then(setHere).catch(() => {});
      if (d.full) { setSay(`This device is out of space. ${d.done} of ${d.total} guides are saved. Free some space, then try again.`); return; }
      if (d.failed) { setSay(`Saved ${d.done} of ${d.total}. ${d.failed} did not download; try again on a better connection.`); return; }
      const day = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long" });
      try { localStorage.setItem(KEY, day); } catch {}
      setSaved(day); setSay(`All ${d.total} guides are saved on this device.`);
    };
    navigator.serviceWorker.addEventListener("message", on);
    return () => { clearTimeout(timer.current); navigator.serviceWorker.removeEventListener("message", on); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (!("serviceWorker" in navigator)) { setSay("This browser cannot save guides for offline use."); return; }
    if (!navigator.onLine) { setSay("You are offline. Connect first, then save the guides."); return; }
    setBusy(true); setSay("Getting ready…");
    const reg = await atMost(8000, navigator.serviceWorker.ready);
    // After an update the old worker can still be in charge for a moment. Wait for the new one.
    if (reg) { await atMost(8000, reg.update().catch(() => {})); const next = reg.installing || reg.waiting; if (next) await atMost(15000, new Promise<void>((r) => { const see = () => { if (next.state === "activated" || next.state === "redundant") r(); }; next.addEventListener("statechange", see); see(); })); }
    if (!reg?.active) { setBusy(false); setSay("Saving is not ready yet. Reload the page and try again."); return; }
    watch();
    reg.active.postMessage({ type: "save-all", urls: slugs.map((s) => `/parks/${s}`) });
  };

  return (
    <div className="offline" id="save">
      <h2>No signal in the park?</h2>
      <p>Save every guide to this device before you leave. It takes about 10 MB.{here !== null && here > 0 && (here >= total ? ` All ${total} are saved${saved ? `, last on ${saved}` : ""}.` : ` ${here} of ${total} are saved now.`)}</p>
      <p className="row"><button className="btn quiet" onClick={save} disabled={busy}>{here !== null && here >= total ? "Update saved guides" : "Save all guides"}</button><InstallButton /></p>
      <p role="status">{say}</p>
    </div>
  );
}

const atMost = <T,>(ms: number, p: Promise<T>) => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

async function countSaved() {
  const found = new Set<string>();
  for (const k of await caches.keys()) if (k.startsWith("wild-")) for (const r of await (await caches.open(k)).keys()) { const path = new URL(r.url).pathname; if (path.startsWith("/parks/")) found.add(path); }
  return found.size;
}
