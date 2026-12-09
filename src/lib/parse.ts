import type { ParsedStatement, RawTxn } from "./types";

const MN = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MI = (m: string) => MN.indexOf(m.slice(0, 3).toLowerCase());

const AMT = /\(?-?\$?\d{1,3}(?:,\d{3})*\.\d{2}\)?(?:\s?CR\b|-(?![\d]))?/gi;
const SKIP = /opening balance|closing balance|previous (statement )?balance|new balance|balance forward|total|minimum payment|credit limit|available credit|interest rate|subtotal|payment due/i;
const MONEY_IN = /deposit|payroll|credit|refund|received/i;

interface LeadDate { y: number | null; m: number; d: number; len: number }

/** Read a date at the start of a line: 2026-09-14, 09/14/2026, Sep 14[, 2026], 14 Sep [2026]. */
export function leadDate(s: string): LeadDate | null {
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})\b/))) return { y: +m[1], m: +m[2] - 1, d: +m[3], len: m[0].length };
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/))) {
    const a = +m[1], b = +m[2];
    let y = +m[3];
    if (y < 100) y += 2000;
    return { y, m: (a > 12 ? b : a) - 1, d: a > 12 ? a : b, len: m[0].length };
  }
  if ((m = s.match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?\b/)) && MI(m[1]) >= 0)
    return { y: m[3] ? +m[3] : null, m: MI(m[1]), d: +m[2], len: m[0].length };
  if ((m = s.match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?(?:\s+(\d{4}))?\b/)) && MI(m[2]) >= 0)
    return { y: m[3] ? +m[3] : null, m: MI(m[2]), d: +m[1], len: m[0].length };
  return null;
}

/** "1,234.56" -> 1234.56; "(12.00)", "-12.00", "12.00-", "12.00 CR" -> negative. */
export function parseAmount(s: string): number {
  const t = s.trim();
  const neg = /^\(|^-|-$|CR$/i.test(t);
  const v = parseFloat(t.replace(/[^\d.]/g, ""));
  return neg ? -v : v;
}

/** Work out the card or account name and whether it is a credit card. */
export function cardInfo(lines: string[], fname: string): { name: string; type: "credit" | "debit" } {
  const head30 = lines.slice(0, 30);
  const top = head30.join("\n");
  let name = "";
  let bi = -1;
  for (const [i, l] of head30.entries()) {
    if (/visa|master ?card|amex|american express|chequing|checking|savings|debit|account/i.test(l) && !/statement period|sample/i.test(l) && l.length < 90) {
      name = l;
      bi = i;
      break;
    }
  }
  name = name.replace(/\s+(account|acct|card number|card no).*$/i, "").replace(/\s*\d[\d -]{5,}$/, "").trim();
  const b0 = (lines[0] || "").trim();
  if (bi > 0 && b0.length < 40 && !/\d/.test(b0) && !name.toLowerCase().includes(b0.split(" ")[0].toLowerCase())) name = `${b0} ${name}`;
  const head = lines.slice(0, 8).join("\n");
  const l4 = (head.match(/(?:ending(?: in)?|\*{2,}|x{4}|•+)\s*(\d{4})\b/i) || head.match(/\b\d{5}-\d{3}(\d{4})\b/) || [])[1] || "";
  if (!name) name = fname.replace(/\.pdf$/i, "").replace(/[-_]\d{4}[-_]\d{2}.*$/, "").replace(/[-_]/g, " ");
  const type = /visa|master ?card|amex|american express|credit/i.test(`${name} ${top.slice(0, 400)}`) && !/chequing|checking|savings/i.test(name) ? "credit" : "debit";
  return { name: name + (l4 ? ` ··${l4}` : ""), type };
}

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/**
 * Turn the text lines of a statement into transactions.
 * Any line that starts with a date and contains an amount is a transaction. For bank accounts
 * with a running balance, the balance change decides whether a line is money in or out.
 */
export function parseStatement(lines: string[], fname: string): ParsedStatement {
  const info = cardInfo(lines, fname);
  const text = lines.join("\n");
  const named = [...text.matchAll(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),\s*(\d{4})/g)].filter((m) => MI(m[1]) >= 0).map((m) => new Date(+m[3], MI(m[1]), +m[2]));
  const isoDates = [...text.matchAll(/\b(20\d{2})-(\d{2})-(\d{2})\b/g)].map((m) => new Date(+m[1], +m[2] - 1, +m[3]));
  const ends = named.concat(isoDates);
  const end = ends.length ? new Date(Math.max(...ends.map(Number))) : new Date();
  const header = lines.find((l) => /withdraw|deposit|debit|credit|balance/i.test(l) && /description|transaction|details/i.test(l)) || "";
  const isBank = /balance/i.test(header);

  let prev: number | null = null;
  const out: RawTxn[] = [];
  for (const raw of lines) {
    const s = raw.trim();
    const d1 = leadDate(s);
    if (!d1) continue;
    let rest = s.slice(d1.len).trim();
    const d2 = leadDate(rest); // posting date
    if (d2) rest = rest.slice(d2.len).trim();
    const am = [...rest.matchAll(AMT)];
    if (/opening balance|balance forward|previous balance/i.test(rest)) {
      if (am.length) prev = parseAmount(am[am.length - 1][0]);
      continue;
    }
    if (!am.length || SKIP.test(rest)) continue;
    const desc = rest.slice(0, am[0].index).replace(/\s+/g, " ").replace(/[\s$-]+$/, "").trim();
    if (!desc) continue;

    let amt: number;
    if (isBank && am.length >= 2) {
      const a = Math.abs(parseAmount(am[0][0]));
      const bal = parseAmount(am[am.length - 1][0]);
      if (prev != null && Math.abs(prev - a - bal) < 0.02) amt = a;
      else if (prev != null && Math.abs(prev + a - bal) < 0.02) amt = -a;
      else amt = MONEY_IN.test(desc) ? -a : a;
      prev = bal;
    } else if (isBank) {
      const a = Math.abs(parseAmount(am[0][0]));
      amt = MONEY_IN.test(desc) ? -a : a;
    } else {
      amt = parseAmount(am[am.length - 1][0]);
    }

    let y = d1.y;
    if (!y) {
      y = end.getFullYear();
      if (+new Date(y, d1.m, d1.d) - +end > 6 * 864e5) y--; // Dec line on a Jan statement
    }
    out.push({ date: iso(y, d1.m, d1.d), desc, amount: Math.round(amt * 100) / 100 });
  }
  return { card: info.name, type: info.type, txns: out };
}
