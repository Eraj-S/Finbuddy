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

## Accounts and privacy

Without an account, statements stay in the browser (localStorage). With an account (Supabase), each user's statements and category choices are saved so they can compare months:

- **App-level encryption.** The finbuddy server encrypts every statement and category choice with AES-256-GCM before saving it (`src/lib/crypto.ts`). The database holds only ciphertext: no merchant names, amounts, dates, card names or file names. The key is `FINBUDDY_DATA_KEY`, a server environment variable that Supabase never sees. **If this key is lost, saved history can't be read**, so keep a copy in a password manager.
- **Row level security.** Every table only returns the signed-in user's rows (`supabase/migrations`), checked by `test/sql/run.sh`.
- Supabase also encrypts its disks and all traffic. Use the Canada (Central) region.
- PDFs themselves are never uploaded; only the transactions read from them are saved.

### Set up accounts

1. Create a free Supabase project in the Canada (Central) region.
2. In its SQL editor, run `supabase/migrations/0001_accounts_history.sql`.
3. In Authentication → URL configuration, set the site URL (e.g. `http://localhost:3000`).
4. Put the Project URL, the publishable key and a new `FINBUDDY_DATA_KEY` (`openssl rand -base64 32`) in `.env.local`.

## Run it

```bash
npm install
cp .env.example .env.local   # add ANTHROPIC_API_KEY to turn on the Claude buttons (optional)
npm run dev                  # http://localhost:3000, then "Try sample data"
npm test                     # parser, categories, dashboard numbers and encryption
test/sql/run.sh              # database privacy rules, against a throwaway local Postgres
```

## Deploy (Vercel, free)

1. Import this repository at vercel.com (Add New → Project). Framework: Next.js, no other settings.
2. Add environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `FINBUDDY_DATA_KEY` (and optionally `ANTHROPIC_API_KEY`).
3. In Supabase → Authentication → URL configuration, set the site URL to the live address and add `https://<your-domain>/auth/callback` to the redirect URLs.

The front page is the marketing page in `public/landing.html` (served at `/` by a rewrite in `next.config.mjs`); the app is at `/app`.

## Layout

| Path | What it is |
|---|---|
| `src/lib/parse.ts` | Statement text → transactions |
| `src/lib/categories.ts` | Categories, merchant rules, merchant keys |
| `src/lib/analyze.ts` | Merging, monthly totals, subscriptions, price rises, big changes |
| `src/lib/pdf.ts` | PDF → text lines (browser) |
| `src/lib/storage.ts` | Guest storage in the browser |
| `src/lib/cloud.ts`, `src/app/api/statements`, `src/app/api/overrides` | Account storage, encrypted on the server |
| `src/lib/crypto.ts` | App-level encryption |
| `src/components/Compare.tsx` | Month against month table |
| `src/lib/claude.ts` | Server-side Claude calls (structured JSON output) |
| `src/app/api/ai/*` | `read` (statement), `categorize` (merchants), `status` |
| `src/components/` | Dashboard UI and charts |
| `public/samples.json` | Text of the 9 fictional sample statements |

## Not yet

Scanned (photo) PDFs, French statements, subscription end-date reminders, card-mix rewards advice, password reset.
