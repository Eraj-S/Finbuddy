import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { categorize, keyOf } from "../src/lib/categories";
import { bigChanges, findRecurring, monthGrid, isPriceRise, mergeTransactions, summarizePeriod, type StatementFile } from "../src/lib/analyze";
import { leadDate, parseAmount, parseStatement } from "../src/lib/parse";

const samples: Record<string, string[]> = JSON.parse(readFileSync(new URL("../public/samples.json", import.meta.url), "utf8"));
const files: StatementFile[] = Object.entries(samples).map(([name, lines], i) => ({ id: `f${i}`, name, parsed: parseStatement(lines, name) }));
const all = mergeTransactions(files);

describe("parsing", () => {
  it("reads dates and amounts in Canadian statement formats", () => {
    expect(leadDate("2026-08-20 X")).toMatchObject({ y: 2026, m: 7, d: 20 });
    expect(leadDate("Aug 16  Aug 18  LOBLAWS")).toMatchObject({ y: null, m: 7, d: 16 });
    expect(leadDate("16 Aug 2026 X")).toMatchObject({ y: 2026, m: 7, d: 16 });
    expect(parseAmount("1,234.56")).toBe(1234.56);
    expect(parseAmount("512.77 CR")).toBe(-512.77);
    expect(parseAmount("(12.00)")).toBe(-12);
  });

  it("names each card and its type", () => {
    const visa = files.find((f) => f.name === "tamarack-visa-2026-09.pdf")!.parsed!;
    expect(visa.card).toBe("Tamarack Visa Infinite ··4821");
    expect(visa.type).toBe("credit");
    const chq = files.find((f) => f.name === "kestrel-chequing-2026-09.pdf")!.parsed!;
    expect(chq.type).toBe("debit");
  });

  it("matches each credit card statement's printed purchase total", () => {
    for (const [name, lines] of Object.entries(samples)) {
      const printed = lines.find((l) => l.startsWith("Total purchases"));
      if (!printed) continue;
      const want = parseAmount(printed.replace(/^Total purchases \$ /, ""));
      const got = parseStatement(lines, name).txns.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
      expect(got, name).toBeCloseTo(want, 2);
    }
  });

  it("uses the running balance to tell chequing deposits from withdrawals", () => {
    const chq = files.find((f) => f.name === "kestrel-chequing-2026-09.pdf")!.parsed!;
    expect(chq.txns.find((t) => t.desc.startsWith("PAYROLL"))!.amount).toBe(-3150);
    expect(chq.txns.find((t) => t.desc.startsWith("PRE-AUTH RENT"))!.amount).toBe(1950);
  });
});

describe("categories", () => {
  it("normalizes merchant names", () => {
    expect(keyOf("LOBLAWS #1032 TORONTO ON")).toBe("LOBLAWS");
    expect(keyOf("POS PURCHASE FARM BOY #23 TORONTO")).toBe("FARM BOY");
  });

  it("sorts merchants into the finbuddy categories", () => {
    const c = (desc: string, amount = 10) => categorize({ key: keyOf(desc), desc, amount });
    expect(c("HARRY ROSEN YORKDALE TORONTO ON")).toMatchObject({ cat: "clothing", sub: "Formal & office" });
    expect(c("UNIQLO EATON CENTRE TORONTO ON")).toMatchObject({ cat: "clothing", sub: "Casual" });
    expect(c("AIR CANADA 0142123456 WINNIPEG MB")).toMatchObject({ cat: "travel" });
    expect(c("UDEMY.COM SAN FRANCISCO CA")).toMatchObject({ cat: "education" });
    expect(c("PAYMENT - THANK YOU", -980.1)).toMatchObject({ cat: "transfer", sub: "Card payments" });
    expect(c("SOMETHING UNKNOWN")).toMatchObject({ cat: "other", sub: "Uncategorized", src: "none" });
  });

  it("lets the user's choice win over the rules", () => {
    expect(categorize({ key: "MARRIOTT DOWNTOWN", desc: "MARRIOTT DOWNTOWN CALGARY AB", amount: 200 }, { "MARRIOTT DOWNTOWN": "travel|Work" })).toMatchObject({ sub: "Work", src: "you" });
  });

  it("sorts every sample merchant", () => {
    expect(all.filter((t) => t.src === "none")).toEqual([]);
  });
});

describe("dashboard numbers", () => {
  it("never counts card payments or pay as spending", () => {
    const oct = summarizePeriod(all, "2026-10");
    expect(oct.spend.some((t) => t.cat === "transfer")).toBe(false);
    expect(oct.income).toBe(6300);
  });

  it("flags the Spotify price rise and keeps steady bills steady", () => {
    const rec = findRecurring(summarizePeriod(all, "all").spend);
    const spotify = rec.find((r) => r.key === "SPOTIFY")!;
    expect(spotify).toMatchObject({ first: 11.99, last: 12.99 });
    expect(isPriceRise(spotify)).toBe(true);
    expect(isPriceRise(rec.find((r) => r.key === "NETFLIX")!)).toBe(false);
  });

  it("marks November as partly covered and compares October with September", () => {
    const oct = summarizePeriod(all, "2026-10");
    expect(oct.partial.has("2026-11")).toBe(true);
    expect(oct.prevMonth).toBe("2026-09");
    expect(Array.isArray(bigChanges(oct))).toBe(true);
  });
});

describe("month-over-month comparison", () => {
  it("lines up each category across months and matches the monthly totals", () => {
    const g = monthGrid(all);
    expect(g.months).toEqual(["2026-08", "2026-09", "2026-10", "2026-11"]);
    g.months.forEach((m, i) => {
      expect(g.totals[i]).toBeCloseTo(summarizePeriod(all, m).total, 2);
      expect(g.rows.reduce((s, r) => s + r.values[i], 0)).toBeCloseTo(g.totals[i], 2);
    });
    expect(g.rows.some((r) => r.c.id === "transfer")).toBe(false);
  });

  it("keeps only the latest months when there are many", () => {
    expect(monthGrid(all, new Set(), 2).months).toEqual(["2026-10", "2026-11"]);
  });
});
