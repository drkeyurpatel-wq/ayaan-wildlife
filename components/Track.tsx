import { TRACK_SVG, type Track as Kind } from "@/lib/tracks";

/** The print itself. Decorative: the park or animal name always sits next to it. */
export default function Track({ kind, className = "" }: { kind: Kind; className?: string }) {
  return <svg className={`track ${className}`} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: TRACK_SVG[kind] }} />;
}
