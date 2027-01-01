// The browser's offer to put Wild India on the home screen. Android's Chrome makes it once, soon after the site
// opens, and on any page. SwRegister is on every page and loads this file, so the offer is never missed.
interface Offer extends Event { prompt: () => Promise<unknown> }
let offer: Offer | null = null;
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((f) => f());
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); offer = e as Offer; tell(); });
  window.addEventListener("appinstalled", () => {
    offer = null; tell();
    // Chrome usually says yes at this moment: never clear the journal and the saved guides to make room for something else.
    void navigator.storage?.persist?.().catch(() => {});
  });
}

export const canInstall = () => offer !== null;
/** True when Wild India was opened from the home screen, not in a browser tab. */
export const onHomeScreen = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
export const watchInstall = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
/** Shows the browser's own question. It may be used only once. */
export async function install() { const mine = offer; offer = null; await mine?.prompt(); tell(); }
