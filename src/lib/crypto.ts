import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

/**
 * Server-only app-level encryption for data saved to the database.
 *
 * AES-256-GCM with a fresh random 12-byte nonce per value. Each value is bound to its owner and
 * purpose (additional authenticated data), so a row copied to another user or field won't decrypt.
 * Format: "v1.<nonce>.<tag>.<ciphertext>" (base64url). The "v1" names the key, so the key can be
 * rotated later by adding v2 and re-encrypting.
 */
const VERSION = "v1";

function key(): Buffer {
  const raw = process.env.FINBUDDY_DATA_KEY;
  if (!raw) throw new Error("FINBUDDY_DATA_KEY is not set");
  const k = Buffer.from(raw, "base64");
  if (k.length !== 32) throw new Error("FINBUDDY_DATA_KEY must be 32 bytes, base64 encoded (openssl rand -base64 32)");
  return k;
}

export const encryptionReady = () => {
  try {
    key();
    return true;
  } catch {
    return false;
  }
};

const b64 = (b: Buffer) => b.toString("base64url");

export function encrypt(value: unknown, owner: string, purpose: string): string {
  const nonce = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), nonce);
  c.setAAD(Buffer.from(`${owner}|${purpose}`));
  const ct = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return [VERSION, b64(nonce), b64(c.getAuthTag()), b64(ct)].join(".");
}

export function decrypt<T>(sealed: string, owner: string, purpose: string): T {
  const [v, n, t, ct] = sealed.split(".");
  if (v !== VERSION || !n || !t || ct == null) throw new Error("Unknown encrypted format");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(n, "base64url"));
  d.setAAD(Buffer.from(`${owner}|${purpose}`));
  d.setAuthTag(Buffer.from(t, "base64url"));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8")) as T;
}

/** A keyed hash, for matching a value (like a file name) without storing it. */
export function blindIndex(value: string, owner: string): string {
  return createHmac("sha256", key()).update(`${owner}|${value}`).digest("base64url");
}
