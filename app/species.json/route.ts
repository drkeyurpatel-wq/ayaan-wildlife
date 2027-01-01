import { speciesIndex } from "@/lib/parks";
import { checklist } from "@/lib/wildlife";

export const dynamic = "force-static";
/** Every name the home page can search by, for each park, with the Hindi names added. */
export function GET() {
  const { kinds, parks } = checklist();
  return Response.json(Object.fromEntries(Object.entries(speciesIndex()).map(([slug, text]) => {
    const hindi = new Set((parks[slug]?.k ?? []).map((i) => kinds[i].hindi?.toLowerCase()).filter(Boolean));
    return [slug, [text, ...hindi].join("|")];
  })));
}
