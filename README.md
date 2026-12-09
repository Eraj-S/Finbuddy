# finbuddy

All your expenses, one calm picture. Upload PDF statements from your Canadian debit and credit cards and see one merged, categorized spending dashboard.

## What works today

- Reads PDF statements in the browser (pdf.js). Credit card and chequing layouts, with the running balance used to tell deposits from withdrawals.
- Merges every card, skips duplicates, and never counts card payments or pay as spending.
- Categories: groceries, leisure, travel (leisure / work), clothing (casual / formal & office), personal beauty, wellness, education, medicine, transport, home & bills. Change a category once and every purchase from that shop follows.
- Monthly summary in plain words, donut, month-by-month bars, per-card toggles.
- Subscription and bill detection, with price-rise alerts (e.g. Spotify $11.99 → $12.99).
- "Spent more than last month" heads-up per category.
- Optional Claude help (server-side): read odd statement layouts, sort unknown merchants.

Statements and choices are stored in the browser only (localStorage). Nothing goes to a server unless the user presses a "Claude" button.

## Run it

```bash
npm install
cp .env.example .env.local   # add ANTHROPIC_API_KEY to turn on the Claude buttons (optional)
npm run dev                  # http://localhost:3000, then "Try sample data"
npm test                     # parser, categories and dashboard numbers against the sample statements
```

## Layout

| Path | What it is |
|---|---|
| `src/lib/parse.ts` | Statement text → transactions |
| `src/lib/categories.ts` | Categories, merchant rules, merchant keys |
| `src/lib/analyze.ts` | Merging, monthly totals, subscriptions, price rises, big changes |
| `src/lib/pdf.ts` | PDF → text lines (browser) |
| `src/lib/storage.ts` | Browser storage; swap for an API client when accounts arrive |
| `src/lib/claude.ts` | Server-side Claude calls (structured JSON output) |
| `src/app/api/ai/*` | `read` (statement), `categorize` (merchants), `status` |
| `src/components/` | Dashboard UI and charts |
| `public/samples.json` | Text of the 9 fictional sample statements |

## Not yet

Scanned (photo) PDFs, French statements, subscription end-date reminders, card-mix rewards advice, accounts and sync.
