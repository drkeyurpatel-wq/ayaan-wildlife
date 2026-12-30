"use client";
import { useEffect, useState } from "react";

const KEY = "wild-india-saved";

export default function SaveOffline({ slugs }: { slugs: string[] }) {
  const [say, setSay] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState("");

  useEffect(() => {
    try { setSaved(localStorage.getItem(KEY) || ""); } catch {}
    if (!("serviceWorker" in navigator)) return;
    const on = (e: MessageEvent) => {
      const d = e.data;
      if (d?.type !== "save-progress") return;
      if (!d.end) { setSay(`Saving ${d.done} of ${d.total}…`); return; }
      setBusy(false);
      if (d.failed) { setSay(`Saved ${d.done} of ${d.total}. ${d.failed} did not download; try again on a better connection.`); return; }
      const day = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long" });
      try { localStorage.setItem(KEY, day); } catch {}
      setSaved(day); setSay(`All ${d.total} guides are saved on this device.`);
    };
    navigator.serviceWorker.addEventListener("message", on);
    return () => navigator.serviceWorker.removeEventListener("message", on);
  }, []);

  const save = async () => {
    if (!("serviceWorker" in navigator)) { setSay("This browser cannot save guides for offline use."); return; }
    if (!navigator.onLine) { setSay("You are offline. Connect first, then save the guides."); return; }
    setBusy(true); setSay("Getting ready…");
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 8000))]);
    if (!reg?.active) { setBusy(false); setSay("Saving is not ready yet. Reload the page and try again."); return; }
    reg.active.postMessage({ type: "save-all", urls: slugs.map((s) => `/parks/${s}`) });
  };

  return (
    <div className="offline">
      <h2>No signal in the park?</h2>
      <p>Save every guide to this phone before you leave.{saved ? ` Last saved ${saved}.` : ""}</p>
      <button className="btn quiet" onClick={save} disabled={busy}>{saved ? "Update saved guides" : "Save all guides"}</button>
      <p role="status">{say}</p>
    </div>
  );
}
