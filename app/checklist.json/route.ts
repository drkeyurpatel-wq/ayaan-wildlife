import { checklist } from "@/lib/wildlife";

export const dynamic = "force-static";
export function GET() { return Response.json(checklist()); }
