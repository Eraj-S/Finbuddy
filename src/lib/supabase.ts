"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True when the app is connected to a Supabase project, so accounts are available. */
export const accountsEnabled = Boolean(url && key);

let client: SupabaseClient | null = null;
/**
 * The browser Supabase client. It only ever holds the public key: privacy comes from the
 * row level security policies in supabase/migrations, which limit every row to its owner.
 */
export function supabase(): SupabaseClient | null {
  if (!accountsEnabled) return null;
  return (client ||= createBrowserClient(url!, key!));
}
