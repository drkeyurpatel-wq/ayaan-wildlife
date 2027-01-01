"use client";
import { LOGO_BOX, logo } from "@/lib/logo";

const INSIDE = { __html: logo("var(--paws)") };

export default function Logo() {
  return <svg className="logo" viewBox={`0 0 ${LOGO_BOX.wide} ${LOGO_BOX.high}`} role="img" aria-label="Wild India" dangerouslySetInnerHTML={INSIDE} />;
}
