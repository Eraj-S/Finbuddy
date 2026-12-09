import { CAT, SPEND, categorize, keyOf, type Category } from "./categories";
import type { CategoryId, Overrides, ParsedStatement, Txn } from "./types";

export interface StatementFile {
  id: string;
  name: string;
  parsed?: ParsedStatement;
}

export const ym = (d: string) => d.slice(0, 7);
export const sum = (a: { amount: number }[]) => a.reduce((s, t) => s + t.amount, 0);

/** Merge all statements into one list. The same line in two overlapping statements of one card counts once. */
export function mergeTransactions(files: StatementFile[], overrides: Overrides = {}): Txn[] {
  const seen = new Map<string, string>();
  const out: Txn[] = [];
  for (const f of files) {
    if (!f.parsed) continue;
    f.parsed.txns.forEach((t, i) => {
      const k = `${f.parsed!.card}|${t.date}|${t.desc}|${t.amount}`;
      const owner = seen.get(k);
      if (owner != null && owner !== f.id) return;
      seen.set(k, f.id);
      const key = keyOf(t.desc);
      out.push({ ...t, id: `${f.id}-${i}`, card: f.parsed!.card, file: f.id, key, ...categorize({ key, desc: t.desc, amount: t.amount }, overrides) });
    });
  }
  return out;
}

export interface Recurring { key: string; cat: CategoryId; first: number; last: number; months: number; lastDate: string }

/**
 * Bills and subscriptions: the same merchant charged in two or more months, at most about once a
 * month, at an amount that stays within 6% of its average. A rise from first to last is a price rise.
 */
export function findRecurring(spend: Txn[]): Recurring[] {
  const by: Record<string, Txn[]> = {};
  for (const t of spend) if (t.amount > 0) (by[t.key] ||= []).push(t);
  return Object.entries(by)
    .map(([key, a]) => {
      const months = new Set(a.map((t) => ym(t.date)));
      if (months.size < 2 || a.length > months.size + 1) return null;
      a.sort((x, y) => (x.date < y.date ? -1 : 1));
      const mean = sum(a) / a.length;
      if (a.some((t) => Math.abs(t.amount - mean) / mean > 0.06)) return null;
      return { key, cat: a[0].cat, first: a[0].amount, last: a[a.length - 1].amount, months: months.size, lastDate: a[a.length - 1].date };
    })
    .filter((r): r is Recurring => r != null)
    .sort((a, b) => b.last - b.first - (a.last - a.first) || b.last - a.last);
}

export const isPriceRise = (r: Recurring) => r.last > r.first + 0.009;

/** Months the statements only partly cover (first or last month starting late / ending early). */
export function partialMonths(spend: Txn[]): Set<string> {
  const dates = spend.map((t) => t.date).sort();
  const out = new Set<string>();
  if (!dates.length) return out;
  const a = dates[0], b = dates[dates.length - 1];
  if (+a.slice(8) > 3) out.add(ym(a));
  const lastDay = new Date(+b.slice(0, 4), +b.slice(5, 7), 0).getDate();
  if (+b.slice(8) < lastDay - 3) out.add(ym(b));
  return out;
}

export interface CategoryTotal { c: Category; v: number; prev: number | null; subs: { s: string; v: number }[] }

export interface Period {
  month: string; // "YYYY-MM" or "all"
  prevMonth: string | null;
  spend: Txn[];
  prevSpend: Txn[] | null;
  total: number;
  prevTotal: number | null;
  income: number;
  ranked: CategoryTotal[];
}

/** Everything the dashboard needs for one month (or "all"), with cards the user switched off left out. */
export function summarizePeriod(all: Txn[], month: string, offCards: Set<string> = new Set()): Period & { months: string[]; partial: Set<string> } {
  const spendAll = all.filter((t) => !CAT[t.cat].excluded && !offCards.has(t.card));
  const months = [...new Set(all.filter((t) => !CAT[t.cat].excluded).map((t) => ym(t.date)))].sort();
  const partial = partialMonths(all.filter((t) => !CAT[t.cat].excluded));
  const isAll = month === "all";
  const spend = isAll ? spendAll : spendAll.filter((t) => ym(t.date) === month);
  const pi = months.indexOf(month);
  const pm0 = pi > 0 ? months[pi - 1] : null;
  const prevMonth = pm0 && !partial.has(pm0) && !partial.has(month) ? pm0 : null;
  const prevSpend = prevMonth ? spendAll.filter((t) => ym(t.date) === prevMonth) : null;
  const income = -all
    .filter((t) => t.cat === "transfer" && t.sub === "Income & deposits" && !offCards.has(t.card) && (isAll || ym(t.date) === month))
    .reduce((s, t) => s + t.amount, 0);
  const ranked = SPEND.map((c) => {
    const inCat = spend.filter((t) => t.cat === c.id);
    return {
      c,
      v: sum(inCat),
      prev: prevSpend ? sum(prevSpend.filter((t) => t.cat === c.id)) : null,
      subs: c.subs.map((s) => ({ s, v: sum(inCat.filter((t) => t.sub === s)) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v),
    };
  })
    .filter((r) => r.v > 0)
    .sort((a, b) => b.v - a.v);
  return {
    month, prevMonth, spend, prevSpend, total: sum(spend), prevTotal: prevSpend ? sum(prevSpend) : null, income, ranked, months, partial,
  };
}

/** The latest fully covered month, which is the one the dashboard opens on. */
export function defaultMonth(months: string[], partial: Set<string>): string {
  const full = months.filter((m) => !partial.has(m));
  return full.length ? full[full.length - 1] : months[months.length - 1] || "all";
}

export interface CategoryChange { c: Category; now: number; before: number; diff: number }

/** Categories that moved by at least $40 and 20% against the previous month: the overspending heads-up. */
export function bigChanges(p: Period, limit = 3): CategoryChange[] {
  if (!p.prevSpend?.length) return [];
  return SPEND.filter((c) => c.id !== "other")
    .map((c) => {
      const now = sum(p.spend.filter((t) => t.cat === c.id));
      const before = sum(p.prevSpend!.filter((t) => t.cat === c.id));
      return { c, now, before, diff: now - before };
    })
    .filter((x) => x.before > 0 && Math.abs(x.diff) >= 40 && Math.abs(x.diff) / x.before >= 0.2)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
    .slice(0, limit);
}

export interface MonthGrid {
  months: string[];
  rows: { c: Category; values: number[] }[];
  totals: number[];
}

/**
 * Spending per category for each month, oldest first: the month-over-month comparison.
 * Shows the last `max` months; categories with no spending in any of them are left out.
 */
export function monthGrid(all: Txn[], offCards: Set<string> = new Set(), max = 6): MonthGrid {
  const spend = all.filter((t) => !CAT[t.cat].excluded && !offCards.has(t.card));
  const months = [...new Set(spend.map((t) => ym(t.date)))].sort().slice(-max);
  const rows = SPEND.map((c) => ({ c, values: months.map((m) => sum(spend.filter((t) => t.cat === c.id && ym(t.date) === m))) }))
    .filter((r) => r.values.some((v) => v > 0))
    .sort((a, b) => sum(b.values.map((amount) => ({ amount }))) - sum(a.values.map((amount) => ({ amount }))));
  const totals = months.map((m) => sum(spend.filter((t) => ym(t.date) === m)));
  return { months, rows, totals };
}
