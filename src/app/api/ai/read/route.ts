import { aiErrorResponse, askJSON } from "../../../../lib/claude";
import type { ParsedStatement } from "../../../../lib/types";

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["card", "transactions"],
  properties: {
    card: {
      type: "object",
      additionalProperties: false,
      required: ["name", "last4", "type"],
      properties: { name: { type: "string" }, last4: { type: "string" }, type: { type: "string", enum: ["credit", "debit"] } },
    },
    transactions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["date", "description", "amount"],
        properties: { date: { type: "string" }, description: { type: "string" }, amount: { type: "number" } },
      },
    },
  },
};

interface Answer { card: { name: string; last4: string; type: "credit" | "debit" }; transactions: { date: string; description: string; amount: number }[] }

/** Read a statement whose layout the built-in parser could not handle. Body: { lines: string[] } */
export async function POST(req: Request) {
  const { lines } = (await req.json()) as { lines?: unknown };
  if (!Array.isArray(lines) || !lines.every((l) => typeof l === "string")) return Response.json({ error: "bad_request" }, { status: 400 });
  const text = lines.join("\n");
  if (text.length > 200_000) return Response.json({ error: "too_long", message: "This statement is too long to read in one go" }, { status: 413 });
  try {
    const v = await askJSON<Answer>(
      `You extract transactions from a Canadian bank or credit card statement. The text below was pulled from a PDF, so columns may be jumbled.
amount is positive for money out (purchases, fees, withdrawals, bill payments) and negative for money in (payments to this card, refunds, deposits). Use the transaction date, not the posting date, as YYYY-MM-DD. Skip balances, totals and summaries. Infer the year from the statement period if it is not printed. Amounts are CAD. card.name is the issuer and product, e.g. "Scotiabank Momentum Visa"; card.last4 is the last 4 digits or "".
Statement text:
"""
${text}
"""`,
      SCHEMA,
    );
    const out: ParsedStatement = {
      card: v.card.name.slice(0, 60) + (/^\d{4}$/.test(v.card.last4) ? ` ··${v.card.last4}` : ""),
      type: v.card.type,
      txns: v.transactions
        .filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.date) && Number.isFinite(t.amount) && t.description)
        .map((t) => ({ date: t.date, desc: t.description.slice(0, 120), amount: Math.round(t.amount * 100) / 100 })),
    };
    return Response.json(out);
  } catch (e) {
    return aiErrorResponse(e);
  }
}
