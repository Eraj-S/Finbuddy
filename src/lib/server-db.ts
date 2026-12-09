import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { encryptionReady } from "./crypto";

/**
 * A Supabase client acting as the signed-in user (their session comes from cookies), so the
 * database's row level security still applies to everything the server does on their behalf.
 */
export async function userDb(): Promise<{ db: SupabaseClient; userId: string } | Response> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return Response.json({ error: "accounts_disabled" }, { status: 503 });
  if (!encryptionReady()) return Response.json({ error: "encryption_not_configured" }, { status: 503 });
  const jar = await cookies();
  const db = createServerClient(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) jar.set(name, value, options);
        } catch {
          /* read-only cookie store; the browser client refreshes the session */
        }
      },
    },
  });
  const { data, error } = await db.auth.getUser(); // verified with Supabase, not just decoded
  if (error || !data.user) return Response.json({ error: "signed_out" }, { status: 401 });
  return { db, userId: data.user.id };
}
