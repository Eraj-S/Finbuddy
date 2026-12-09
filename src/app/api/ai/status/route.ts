import { aiEnabled } from "../../../../lib/claude";

export const dynamic = "force-dynamic";
export function GET() {
  return Response.json({ enabled: aiEnabled() });
}
