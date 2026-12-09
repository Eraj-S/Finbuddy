import { beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { blindIndex, decrypt, encrypt } from "../src/lib/crypto";

beforeAll(() => { process.env.FINBUDDY_DATA_KEY = randomBytes(32).toString("base64"); });

describe("app-level encryption", () => {
  const data = { name: "visa-2026-10.pdf", txns: [{ date: "2026-10-01", desc: "LOBLAWS #1032", amount: 81.88 }] };

  it("round-trips and hides the content", () => {
    const sealed = encrypt(data, "user-a", "statement");
    expect(sealed).toMatch(/^v1\./);
    expect(sealed).not.toContain("LOBLAWS");
    expect(sealed).not.toContain("81.88");
    expect(decrypt(sealed, "user-a", "statement")).toEqual(data);
  });

  it("uses a fresh nonce every time", () => {
    expect(encrypt(data, "user-a", "statement")).not.toBe(encrypt(data, "user-a", "statement"));
  });

  it("refuses a value moved to another user or field, or tampered with", () => {
    const sealed = encrypt(data, "user-a", "statement");
    expect(() => decrypt(sealed, "user-b", "statement")).toThrow();
    expect(() => decrypt(sealed, "user-a", "overrides")).toThrow();
    const parts = sealed.split(".");
    parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("AA") ? "BB" : "AA");
    expect(() => decrypt(parts.join("."), "user-a", "statement")).toThrow();
  });

  it("can't be read with a different key", () => {
    const sealed = encrypt(data, "user-a", "statement");
    process.env.FINBUDDY_DATA_KEY = randomBytes(32).toString("base64");
    expect(() => decrypt(sealed, "user-a", "statement")).toThrow();
  });

  it("matches file names per user without storing them", () => {
    expect(blindIndex("a.pdf", "u1")).toBe(blindIndex("a.pdf", "u1"));
    expect(blindIndex("a.pdf", "u1")).not.toBe(blindIndex("a.pdf", "u2"));
    expect(blindIndex("a.pdf", "u1")).not.toContain("a.pdf");
  });
});
