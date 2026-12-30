import { speciesIndex } from "@/lib/parks";

export const dynamic = "force-static";
export function GET() { return Response.json(speciesIndex()); }
