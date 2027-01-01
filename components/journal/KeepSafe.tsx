"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LAST_BACKUP, NO_HINT, dayOf, eraseAll, forgetChoices, recall, remember, today, type Sighting } from "@/lib/journal";
import { canInstall, install, onHomeScreen, watchInstall } from "@/lib/install";
import { bringBack, handOver, makeBackup, noteBackup, type Back } from "./backup";
import { Dialog, longDay, many, type Told } from "./bits";
import { forgetDrafts } from "./EntryDialog";

/** Said wherever we say that the journal is kept. A website cannot tell whether a window is private, so everybody reads it. */
export const PRIVATE_WINDOW = "In a private window, your journal is deleted when you close the window.";

/** Makes and hands over the backup. */
export async function backUp(list: Sighting[], tell: (t: Told) => void) {
  try {
    const { file, lost } = await makeBackup(list), how = await handOver(file, "My Wild India journal");
    if (how === "stopped") return;
    noteBackup();
    const but = lost ? ` ${many(lost, "photo")} could not be read and ${lost === 1 ? "is" : "are"} not in it.` : "";
    tell({ text: (how === "shared" ? "Backup shared." : "Backup saved to your downloads. Keep a copy somewhere other than this device.") + but, bad: !!lost });
  } catch { tell({ text: "The backup could not be made. Close other apps and try again.", bad: true }); }
}

/** What came back from a file, and what did not. */
function welcome({ added, had, photos, filled, differ, bad, lost, stopped }: Back): Told {
  const came = [added && many(added, "sighting"), photos && many(photos, "missing photo")].filter(Boolean).join(" and ");
  const nothing = differ ? "Nothing new was added." : bad || lost ? "Everything we could read in that backup is already here." : "Everything in that backup is already here.";
  const text = [
    came ? `${came} brought back${stopped ? ", but not the rest" : ""}.` : !filled && nothing,
    filled ? `${many(filled, "sighting")} got back a missing note, number or place.` : "",
    added && had ? `${had} ${had === 1 ? "was" : "were"} already here.` : "",
    differ ? differ === 1 ? "1 sighting is different in the backup. We kept the one in your journal. Keep the file if you may want the other one." : `${differ} sightings are different in the backup. We kept the ones in your journal. Keep the file if you may want the others.` : "",
    stopped,
    lost ? `${many(lost, "photo")} in the backup ${lost === 1 ? "is" : "are"} damaged and did not come back.` : "",
    bad ? `The file is damaged, and ${many(bad, "more sighting")} could not be read.` : "",
    (bad || lost) && !stopped ? `${differ ? "" : "Keep the file. "}If you have another copy, bring that back too.` : "",
  ].filter(Boolean).join(" ");
  return { text, bad: !!(bad || lost || differ || stopped) };
}

/** Backup, bring back and erase, at the foot of the journal. */
export function KeepSafe({ list, tell }: { list: Sighting[]; tell: (t: Told) => void }) {
  const [sure, setSure] = useState(false), [busy, setBusy] = useState(""), [last, setLast] = useState<string | null>(null), pick = useRef<HTMLInputElement>(null);
  useEffect(() => setLast(recall(LAST_BACKUP)), [busy]);
  const photos = list.filter((s) => s.photo).length;
  const save = async () => { setBusy("Making your backup. A journal with many photos takes a little while."); await backUp(list, tell); setBusy(""); };
  async function bring(f: File | undefined) {
    if (!f) return;
    setBusy("Reading the backup.");
    try { tell(welcome(await bringBack(f, (n) => setBusy(`Reading the backup. ${many(n, "sighting")} brought back so far.`)))); }
    catch (e) { tell({ text: (e as Error).message, bad: true }); }
    setBusy("");
  }
  return (
    <section className="keep" id="keep">
      {!list.length ? <><h2>Have you kept a journal before?</h2><p>If you saved a backup on another device or browser, you can bring it back here.</p></> : <><h2>Keep it safe</h2>
      <p>Your journal is only on this device. If the device is lost or the browser is cleared, it goes too. Another browser on the same phone does not have it, so take a backup with you if you change browsers. {PRIVATE_WINDOW} A backup is one file with everything in it, photos included.{last && ` You last saved one on ${longDay(last)}.`}</p></>}
      <p className="row">
        {list.length > 0 && <button type="button" className="btn quiet" disabled={!!busy} onClick={save}>Save a backup</button>}
        <button type="button" className="btn quiet" disabled={!!busy} onClick={() => pick.current?.click()}>Bring back a backup</button>
        <input ref={pick} type="file" className="sr" tabIndex={-1} aria-hidden="true" name="backup" accept=".json,application/json" onChange={(e) => { void bring(e.target.files?.[0]); e.target.value = ""; }} />
      </p>
      <p className="note" role="status">{busy}</p>
      {list.length > 0 && <p className="ends"><button type="button" className="link" onClick={() => setSure(true)}>Erase my journal</button><Link className="go" href="/privacy" prefetch={false}>What stays private</Link><Link className="go" href="/about#photos" prefetch={false}>Who took the photos</Link></p>}
      {sure && <Dialog label="Erase my journal" title="Erase your whole journal?" className="small" onClose={() => setSure(false)}>
        <p>{many(list.length, "sighting")}{photos ? ` and ${many(photos, "photo")}` : ""} will be gone from this device for good. If you might want them again, save a backup first.</p>
        <p className="row">
          <button type="button" className="btn" onClick={async () => { try { await eraseAll(); forgetChoices(); forgetDrafts(); tell({ text: "Your journal is empty now." }); } catch (e) { tell({ text: (e as Error).message, bad: true }); } setSure(false); }}>Erase everything</button>
          <button type="button" className="btn quiet" onClick={() => setSure(false)}>Keep my journal</button>
        </p>
      </Dialog>}
    </section>
  );
}

/** How this visitor can put Wild India on the home screen. "" when it is there already, or when we do not know how. */
function useHomeScreen() {
  const [how, setHow] = useState<"" | "apple" | "offer" | "menu">("");
  useEffect(() => {
    // An iPad says it is a Mac, but no Mac has a touch screen.
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const look = () => setHow(onHomeScreen() ? "" : apple ? "apple" : canInstall() ? "offer" : /Android/.test(navigator.userAgent) ? "menu" : "");
    look();
    return watchInstall(look);
  }, []);
  return how;
}
/** How many sightings were written down after a day. Days are text like "2027-01-31", so they can be compared as they are. */
const since = (list: Sighting[], day: string) => list.filter((s) => dayOf(new Date(s.made)) > day).length;

/** One calm note for people who use the site in a browser tab, once they have a few sightings to lose.
    Someone who closes it sees it once more, when 20 sightings have been added that are in no backup. */
export function HomeScreenHint({ list, tell }: { list: Sighting[]; tell: (t: Told) => void }) {
  const how = useHomeScreen(), [closed, setClosed] = useState<string | null>("never"); // the day it was closed, or "never" again
  useEffect(() => setClosed(recall(NO_HINT)), []);
  const fresh = closed && closed !== "never" ? since(list, [closed, recall(LAST_BACKUP) ?? ""].sort()[1]) : 0;
  if (!how || list.length < 3 || (closed && fresh < 20)) return null;
  const close = () => { const to = closed ? "never" : today(); remember(NO_HINT, to); setClosed(to); };
  return (
    <aside className="hint">
      {closed && <p>You have added {fresh} sightings that are not in a backup yet. <button type="button" className="link" onClick={() => void backUp(list, tell)}>Save a backup</button></p>}
      {how === "apple" ? <>
        <p>iPhones and iPads clear a website&apos;s journal if you do not open it for a week. On your home screen, Wild India keeps it.</p>
        <details><summary>How to add it</summary>
          <ol className="steps">
            <li>Save a backup here. The home screen app starts with an empty journal.</li>
            <li>Tap the Share button of your browser, then “Add to Home Screen”.</li>
            <li>Open Wild India from your home screen, go to Journal and choose “Bring back a backup”.</li>
          </ol>
          <button type="button" className="btn quiet" onClick={() => void backUp(list, tell)}>Save a backup</button>
        </details>
      </> : <p>Put Wild India on your home screen and it opens like an app, and your device is less likely to clear the journal.{how === "menu" && " Open the browser menu and choose “Add to Home screen”."}</p>}
      <p className="row">
        {how === "offer" && <button type="button" className="btn quiet" onClick={async () => { await install(); close(); }}>Add to home screen</button>}
        <button type="button" className="link" onClick={close}>{closed ? "Do not show this again" : "Close this note"}</button>
      </p>
    </aside>
  );
}

/** The same warning in one line, for iPhone and iPad owners who only use the tick lists. */
export function AppleNote({ list }: { list: Sighting[] }) {
  const how = useHomeScreen(), [day, setDay] = useState("");
  useEffect(() => setDay(recall(LAST_BACKUP) ?? ""), []);
  if (how !== "apple" || !since(list, day)) return null;
  return <p className="note">iPhones and iPads clear a website&apos;s ticks if you do not open it for a week. <Link href="/journal" prefetch={false}>Keep them safe in your journal</Link></p>;
}
