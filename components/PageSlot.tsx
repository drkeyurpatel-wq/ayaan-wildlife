"use client";

/** Holds the page inside the shared frame. It looks useless, and it is not.
    React 19.2 loses its place when it has to wait for a file right inside an HTML element, and then draws the whole page again
    (github.com/react/react/issues/37584). Waiting inside a component is safe, so the page waits here and not in the <div>.
    Once Next.js brings a React with the fix from pull request 35494, this can go. */
export default function PageSlot({ children }: { children: React.ReactNode }) {
  return children;
}
