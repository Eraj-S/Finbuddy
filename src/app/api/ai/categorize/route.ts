import { OPTIONS } from "../../../../lib/categories";
import { aiErrorResponse, askJSON } from "../../../../lib/claude";

/** Sort unknown merchants into categories. Body: { merchants: string[] } -> { [merchant]: "cat|Sub" } */
export async function POST(req: Request) {
  const { merchants } = (await req.json()) as { merchants?: unknown };
  if (!Array.isArray(merchants) || !merchants.every((m) => typeof m === "string")) return Response.json({ error: "bad_request" }, { status: 400 });
  const keys = [...new Set(merchants as string[])].slice(0, 150);
  if (!keys.length) return Response.json({});
  try {
    const v = await askJSON<{ results: { merchant: string; category: string }[] }>(
      `Categorize these Canadian card-statement merchants. For each merchant pick exactly one category option. Use "other|Uncategorized" only if you truly cannot tell. Return one result per merchant, with the merchant string exactly as given.
Merchants: ${JSON.stringify(keys)}`,
      {
        type: "object",
        additionalProperties: false,
        required: ["results"],
        properties: {
          results: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["merchant", "category"],
              properties: { merchant: { type: "string" }, category: { type: "string", enum: OPTIONS } },
            },
          },
        },
      },
    );
    const out: Record<string, string> = {};
    for (const r of v.results) if (keys.includes(r.merchant) && OPTIONS.includes(r.category) && r.category !== "other|Uncategorized") out[r.merchant] = r.category;
    return Response.json(out);
  } catch (e) {
    return aiErrorResponse(e);
  }
}
