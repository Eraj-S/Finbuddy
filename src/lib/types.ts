export type CategoryId =
  | "groceries" | "leisure" | "travel" | "clothing" | "beauty" | "wellness"
  | "education" | "medicine" | "transport" | "home" | "other" | "transfer";

/** A transaction as read off a statement. amount > 0 is money out, < 0 is money in. */
export interface RawTxn { date: string; desc: string; amount: number }

export interface ParsedStatement { card: string; type: "credit" | "debit"; txns: RawTxn[] }

export interface Txn extends RawTxn {
  id: string;
  card: string;
  file: string;
  /** Normalized merchant key, e.g. "LOBLAWS". Category overrides are stored per key. */
  key: string;
  cat: CategoryId;
  sub: string;
  /** Where the category came from: a built-in rule, the user, Claude, or nothing (a guess). */
  src: "rule" | "you" | "claude" | "none";
}

export type Overrides = Record<string, string>; // merchant key -> "cat|Sub"
