import { encrypt } from "../../../lib/crypto";
import { userDb } from "../../../lib/server-db";

export const dynamic = "force-dynamic";

/** Replace the signed-in user's category choices. Body: { overrides: { merchant: "cat|Sub" } } */
export async function PUT(req: Request) {
  const s = await userDb();
  if (s instanceof Response) return s;
  const { overrides } = (await req.json()) as { overrides?: unknown };
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) return Response.json({ error: "bad_request" }, { status: 400 });
  const clean = Object.fromEntries(Object.entries(overrides).filter(([k, v]) => typeof v === "string" && k.length < 200 && v.length < 100));
  const { error } = await s.db
    .from("user_data")
    .upsert({ overrides: encrypt(clean, s.userId, "overrides"), updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return Response.json({ error: "db_error" }, { status: 502 });
  return Response.json({ ok: true });
}
