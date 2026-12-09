import { blindIndex, decrypt, encrypt } from "../../../lib/crypto";
import { userDb } from "../../../lib/server-db";
import type { ParsedStatement } from "../../../lib/types";

export const dynamic = "force-dynamic";
type Payload = { name: string } & ParsedStatement;

/** The signed-in user's statements and category choices, decrypted. */
export async function GET() {
  const s = await userDb();
  if (s instanceof Response) return s;
  const [st, ud] = await Promise.all([
    s.db.from("statements").select("id, payload").order("created_at"),
    s.db.from("user_data").select("overrides").maybeSingle(),
  ]);
  if (st.error || ud.error) return Response.json({ error: "db_error" }, { status: 502 });
  const files = st.data.map((r) => {
    const p = decrypt<Payload>(r.payload, s.userId, "statement");
    return { id: r.id as string, name: p.name, parsed: { card: p.card, type: p.type, txns: p.txns } };
  });
  const overrides = ud.data ? decrypt<Record<string, string>>(ud.data.overrides, s.userId, "overrides") : {};
  return Response.json({ files, overrides });
}

/** Save one statement. Body: { name, parsed }. Saving the same file name again replaces it. */
export async function PUT(req: Request) {
  const s = await userDb();
  if (s instanceof Response) return s;
  const { name, parsed } = (await req.json()) as { name?: unknown; parsed?: ParsedStatement };
  if (typeof name !== "string" || !name || !parsed || !Array.isArray(parsed.txns) || typeof parsed.card !== "string")
    return Response.json({ error: "bad_request" }, { status: 400 });
  const txns = parsed.txns
    .filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.date) && typeof t.desc === "string" && Number.isFinite(t.amount))
    .map((t) => ({ date: t.date, desc: t.desc.slice(0, 200), amount: t.amount }));
  const payload: Payload = { name: name.slice(0, 200), card: parsed.card.slice(0, 100), type: parsed.type === "credit" ? "credit" : "debit", txns };
  const { data, error } = await s.db
    .from("statements")
    .upsert(
      { name_hash: blindIndex(payload.name, s.userId), payload: encrypt(payload, s.userId, "statement"), updated_at: new Date().toISOString() },
      { onConflict: "user_id,name_hash" },
    )
    .select("id")
    .single();
  if (error) return Response.json({ error: "db_error" }, { status: 502 });
  return Response.json({ id: data.id });
}

export async function DELETE(req: Request) {
  const s = await userDb();
  if (s instanceof Response) return s;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return Response.json({ error: "bad_request" }, { status: 400 });
  const { error } = await s.db.from("statements").delete().eq("id", id);
  if (error) return Response.json({ error: "db_error" }, { status: 502 });
  return Response.json({ ok: true });
}
