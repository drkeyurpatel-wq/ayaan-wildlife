import type { MetadataRoute } from "next";
import { allParks } from "@/lib/parks";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/animals", "/plan", "/trip", "/journal", "/checklist", "/gallery", "/about", "/privacy", ...allParks().map((p) => `/parks/${p.slug}`)].map((u) => ({ url: SITE + u }));
}
