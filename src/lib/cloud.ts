"use client";
import type { StatementFile } from "./analyze";
import type { Overrides, ParsedStatement } from "./types";

/**
 * Account storage. The browser talks to finbuddy's own server, which encrypts everything before
 * it reaches the database (see src/lib/crypto.ts), so the database only holds ciphertext.
 */
async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

export const loadCloud = () => call<{ files: StatementFile[]; overrides: Overrides }>("GET", "/api/statements");
export const saveStatement = async (name: string, parsed: ParsedStatement) => (await call<{ id: string }>("PUT", "/api/statements", { name, parsed })).id;
export const deleteStatement = (id: string) => call("DELETE", `/api/statements?id=${encodeURIComponent(id)}`);
export const saveAllOverrides = (overrides: Overrides) => call("PUT", "/api/overrides", { overrides });
