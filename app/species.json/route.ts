import { kindFindable, plain } from "@/components/journal/find";
import { speciesIndex } from "@/lib/parks";
import { checklist } from "@/lib/wildlife";

export const dynamic = "force-static";
/** The words the home page can search by, for each park: every name, with Hindi and everyday names added. Each word is there once, to keep the file small. */
export function GET() {
  const { kinds, parks } = checklist(), names = kinds.map((k) => kindFindable(k).words.join(" "));
  return Response.json(Object.fromEntries(Object.entries(speciesIndex()).map(([slug, text]) => {
    const all = [plain(text), ...(parks[slug]?.k ?? []).map((i) => names[i])].join(" ");
    return [slug, [...new Set(all.split(" "))].join(" ")];
  })));
}
