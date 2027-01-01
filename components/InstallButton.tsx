"use client";
import { useSyncExternalStore } from "react";
import { canInstall, install, watchInstall } from "@/lib/install";

/** Only there when the browser has offered to install the site. */
export default function InstallButton({ className = "btn quiet" }: { className?: string }) {
  const can = useSyncExternalStore(watchInstall, canInstall, () => false);
  return can ? <button type="button" className={className} onClick={() => void install()}>Add to home screen</button> : null;
}
