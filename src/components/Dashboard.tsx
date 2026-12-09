"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { bigChanges, defaultMonth, monthGrid, findRecurring, isPriceRise, mergeTransactions, sum, summarizePeriod, ym, type StatementFile } from "../lib/analyze";
import { CAT, CATS, nice } from "../lib/categories";
import { CAD, CAD0, monthLabel, monthName, shortDate } from "../lib/format";
import { parseStatement } from "../lib/parse";
import { loadFiles, loadOverrides, saveFiles, saveOverrides } from "../lib/storage";
import { deleteStatement, loadCloud, saveAllOverrides, saveStatement } from "../lib/cloud";
import { accountsEnabled, supabase } from "../lib/supabase";
import { Compare } from "./Compare";
import type { Overrides, ParsedStatement, Txn } from "../lib/types";
import { Donut, MonthBars, Tooltip, type Slice, type Tip } from "./charts";
import { Icon } from "./Icons";

type FileState = StatementFile & {
  status: "busy" | "ok" | "none" | "bad"; msg: string; lines?: string[]; size?: number;
  /** Sample statements are never saved to an account. */
  sample?: boolean;
  /** Saved to the signed-in account and unchanged since. */
  saved?: boolean;
};

const statusFor = (p: ParsedStatement): Pick<FileState, "status" | "msg"> =>
  p.txns.length ? { status: "ok", msg: `${p.txns.length} transactions` } : { status: "none", msg: "No transactions found" };

const aiMessage = (code?: string) =>
  code === "rate_limited" ? "Claude is busy, try again in a minute" : code === "disabled" ? "Claude is not set up on this server" : "Claude could not finish that, try again";

export default function Dashboard() {
  const [files, setFiles] = useState<FileState[]>([]);
  const [overrides, setOverrides] = useState<Overrides>({});
  const [month, setMonth] = useState<string | null>(null);
  const [offCards, setOffCards] = useState<Set<string>>(new Set());
  const [openCat, setOpenCat] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [fcat, setFcat] = useState("");
  const [limit, setLimit] = useState(25);
  const [aiOn, setAiOn] = useState(false);
  const [sorting, setSorting] = useState(false);
  const [tip, setTip] = useState<Tip | null>(null);
  const [toast, setToastText] = useState("");
  const [over, setOver] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pick = useRef<HTMLInputElement>(null);
  const loaded = useRef(false);
  // undefined while we check, null for a guest, the email when signed in
  const [user, setUser] = useState<string | null | undefined>(accountsEnabled ? undefined : null);
  const [guestCount, setGuestCount] = useState(0);
  const saving = useRef(new Set<string>());

  const showToast = useCallback((s: string) => {
    setToastText(s);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastText(""), 2600);
  }, []);

  useEffect(() => {
    fetch("/api/ai/status").then((r) => r.json()).then((j) => setAiOn(Boolean(j.enabled))).catch(() => {});
    const db = supabase();
    if (!db) return;
    db.auth.getSession().then(({ data }) => setUser(data.session?.user.email ?? null));
    const { data } = db.auth.onAuthStateChange((_e, session) => setUser(session?.user.email ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  // Load statements: from the account when signed in, otherwise from this browser.
  useEffect(() => {
    if (user === undefined) return;
    loaded.current = false;
    const local = loadFiles();
    if (user === null) {
      setOverrides(loadOverrides());
      setFiles(local.map((f) => ({ ...f, ...statusFor(f.parsed!) })));
      loaded.current = true;
      return;
    }
    setGuestCount(local.length);
    setFiles([]);
    loadCloud()
      .then(({ files: fs, overrides: ov }) => {
        setOverrides(ov);
        const cloud: FileState[] = fs.map((f) => ({ ...f, ...statusFor(f.parsed!), saved: true }));
        // Keep anything added while the account was loading.
        setFiles((cur) => [...cloud, ...cur.filter((c) => !cloud.some((x) => x.name === c.name))]);
      })
      .catch(() => showToast("Could not load your saved statements. Please refresh."))
      .finally(() => { loaded.current = true; });
  }, [user, showToast]);

  // Keep statements saved: in the account when signed in, otherwise in this browser.
  useEffect(() => {
    if (!loaded.current) return;
    if (user === null) return void saveFiles(files.filter((f) => f.status !== "busy"));
    if (!user) return;
    for (const f of files) {
      if (f.saved || f.sample || !f.parsed || f.status === "busy" || saving.current.has(f.id)) continue;
      saving.current.add(f.id);
      saveStatement(f.name, f.parsed)
        .then((id) => setFiles((fs) => fs.map((x) => (x.id === f.id && x.parsed === f.parsed ? { ...x, id, saved: true } : x))))
        .catch(() => showToast(`Could not save ${f.name} to your account`))
        .finally(() => saving.current.delete(f.id));
    }
  }, [files, user, showToast]);

  function removeFile(f: FileState) {
    setFiles((fs) => fs.filter((x) => x.id !== f.id));
    if (user && f.saved) deleteStatement(f.id).catch(() => showToast(`Could not remove ${f.name} from your account`));
  }

  function storeOverrides(next: Overrides) {
    setOverrides(next);
    if (!user) return saveOverrides(next);
    saveAllOverrides(next).catch(() => showToast("Could not save that category change"));
  }

  function moveGuestStatements() {
    const local = loadFiles();
    setFiles((fs) => [...fs, ...local.filter((l) => !fs.some((f) => f.name === l.name)).map((f) => ({ ...f, ...statusFor(f.parsed!), saved: false }))]);
    const ov = loadOverrides();
    storeOverrides({ ...ov, ...overrides });
    saveFiles([]);
    setGuestCount(0);
    showToast(`Moving ${local.length} statement${local.length === 1 ? "" : "s"} into your account`);
  }

  async function signOut() {
    await supabase()?.auth.signOut();
    setFiles([]);
    setOverrides({});
  }

  const updateFile = (id: string, patch: Partial<FileState>) => setFiles((fs) => fs.map((f) => (f.id === id ? { ...f, ...patch } : f)));

  async function addFiles(list: File[]) {
    const { pdfLines } = await import("../lib/pdf");
    for (const file of list) {
      if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) continue;
      if (files.some((f) => f.name === file.name)) continue;
      const id = `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      setFiles((fs) => [...fs, { id, name: file.name, size: file.size, status: "busy", msg: "Reading…" }]);
      try {
        const lines = await pdfLines(await file.arrayBuffer());
        if (lines.join("").replace(/\s/g, "").length < 40) updateFile(id, { lines, status: "none", msg: "No text in this PDF (scanned image?)" });
        else {
          const parsed = parseStatement(lines, file.name);
          updateFile(id, { lines, parsed, ...statusFor(parsed) });
        }
      } catch (e) {
        updateFile(id, { status: "bad", msg: (e as { name?: string })?.name === "PasswordException" ? "Password-protected PDF" : "Could not read this PDF" });
      }
    }
  }

  async function loadSamples() {
    const samples: Record<string, string[]> = await (await fetch("/samples.json")).json();
    setFiles((fs) => [
      ...fs,
      ...Object.entries(samples)
        .filter(([name]) => !fs.some((f) => f.name === name))
        .map(([name, lines], i) => {
          const parsed = parseStatement(lines, name);
          const st = statusFor(parsed);
          return { id: `s${i}`, name, lines, parsed, sample: true, ...st, msg: `${st.msg} · sample data` };
        }),
    ]);
  }

  async function readWithClaude(f: FileState) {
    if (!f.lines) return;
    updateFile(f.id, { status: "busy", msg: "Claude is reading…" });
    const r = await fetch("/api/ai/read", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lines: f.lines }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      updateFile(f.id, f.parsed ? statusFor(f.parsed) : { status: "none", msg: "No transactions found" });
      return showToast(aiMessage(j.error));
    }
    const parsed = j as ParsedStatement;
    updateFile(f.id, { parsed, saved: false, ...statusFor(parsed), msg: `${statusFor(parsed).msg} · read by Claude` });
  }

  const TX = useMemo(() => mergeTransactions(files, overrides), [files, overrides]);

  async function sortWithClaude() {
    const keys = [...new Set(TX.filter((t) => t.src === "none" && t.cat === "other").map((t) => t.key))];
    if (!keys.length) return;
    setSorting(true);
    try {
      const r = await fetch("/api/ai/categorize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ merchants: keys }) });
      const j = await r.json();
      if (!r.ok) return showToast(aiMessage(j.error));
      storeOverrides({ ...overrides, ...j });
      showToast(`Claude sorted ${Object.keys(j).length} of ${keys.length} merchants`);
    } finally {
      setSorting(false);
    }
  }

  function setCategory(key: string, value: string) {
    storeOverrides({ ...overrides, [key]: value });
    const n = TX.filter((t) => t.key === key).length;
    showToast(`Moved ${n} purchase${n === 1 ? "" : "s"} from ${nice(key)} to ${value.split("|")[1]}`);
  }

  // ----- numbers for the chosen month -----
  const base = useMemo(() => summarizePeriod(TX, "all", offCards), [TX, offCards]);
  const months = base.months, partial = base.partial;
  const cur = month && (month === "all" || months.includes(month)) ? month : defaultMonth(months, partial);
  const P = useMemo(() => summarizePeriod(TX, cur, offCards), [TX, cur, offCards]);
  const recurring = useMemo(() => findRecurring(base.spend), [base.spend]);
  const cards = [...new Set(TX.map((t) => t.card))];
  const has = TX.length > 0;
  const isAll = cur === "all";
  const nM = isAll ? months.length : 1;

  const fileList = (
    <ul className="files">
      {files.map((f) => (
        <li key={f.id} className={f.status === "bad" || f.status === "none" ? "bad" : ""}>
          <b>{f.parsed?.card || f.name}</b>
          <span className="muted">{f.status === "busy" && <><span className="spin" /> </>}{f.msg}{f.parsed ? ` · ${f.name}` : ""}</span>
          {aiOn && f.lines && f.status !== "busy" && <button className="btn" type="button" onClick={() => readWithClaude(f)}>{f.status === "ok" ? "Re-read with Claude" : "Read with Claude"}</button>}
          <button className="btn" type="button" aria-label={`Remove ${f.name}`} onClick={() => removeFile(f)}>Remove</button>
        </li>
      ))}
    </ul>
  );

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); addFiles([...e.dataTransfer.files]); }}
    >
      <header className="top"><div className="wrap">
        <a className="brand" href="/" style={{ color: "inherit", textDecoration: "none" }}><b>finbuddy</b><span>all your expenses, one calm picture</span></a>
        <div className="acts">
          <label className="btn solid" htmlFor="pick">Add statements</label>
          {has || <button className="btn" type="button" onClick={loadSamples}>Try sample data</button>}
          {accountsEnabled && (user
            ? <span className="acct"><span>{user}</span><button className="btn" type="button" onClick={signOut}>Sign out</button></span>
            : user === null && <a className="btn" href="/login">Sign in</a>)}
        </div>
      </div></header>
      <input id="pick" ref={pick} type="file" accept="application/pdf,.pdf" multiple hidden onChange={(e) => { addFiles([...(e.target.files || [])]); e.target.value = ""; }} />

      <main><div className="wrap">
        {accountsEnabled && user === null && (
          <div className="card banner"><p><b>Keep your history.</b> Create a free account to save your statements and compare your spending month after month.</p><a className="btn primary" href="/login">Create an account</a></div>
        )}
        {user && guestCount > 0 && (
          <div className="card banner"><p>You have {guestCount} statement{guestCount === 1 ? "" : "s"} saved in this browser from before you signed in.</p><button className="btn primary" type="button" onClick={moveGuestStatements}>Add them to my account</button></div>
        )}
        {!has ? (
          <section className={`card drop${over ? " over" : ""}`}>
            <div>
              <h2>Bring your statements together</h2>
              <p className="muted">Drop PDF statements from any of your debit and credit cards (RBC, TD, Scotiabank, BMO, CIBC, Amex and more). {user ? "They are saved to your account, and only you can see them." : "They stay in your browser; nothing is sent anywhere unless you press a \u201cClaude\u201d button."}</p>
            </div>
            <div className="acts"><label className="btn primary" htmlFor="pick">Choose PDFs</label><button className="btn" type="button" onClick={loadSamples}>Try sample data</button></div>
            {fileList}
          </section>
        ) : (
          <>
            <details className="card manage"><summary><span>{files.length} statement{files.length === 1 ? "" : "s"} from {cards.length} card{cards.length === 1 ? "" : "s"}</span><span className="muted small">Manage statements</span></summary>{fileList}</details>
            <Hero P={P} months={months} partial={partial} cur={cur} nM={nM} recurring={recurring} onMonth={(m) => { setMonth(m); setLimit(25); }} onTip={setTip}
              onPickCat={(id) => { setOpenCat(id); document.getElementById("catrows")?.scrollIntoView({ behavior: "smooth", block: "center" }); }} />
            <Tiles P={P} cur={cur} partial={partial} nM={nM} />
            <div className="grid2">
              <section className="card"><h2>Where your money went</h2><p className="lead">Tap a category to see what is inside it.</p>
                <ul className="rows" id="catrows">
                  {P.ranked.map((r) => {
                    const max = Math.max(1, P.ranked[0]?.v || 1);
                    const open = openCat === r.c.id;
                    const d = r.prev != null ? r.v - r.prev : null;
                    return (
                      <li key={r.c.id}>
                        <button className="row" type="button" aria-expanded={open} onClick={() => setOpenCat(open ? null : r.c.id)}>
                          <span className="n"><span className="sw" style={{ background: `var(--c-${r.c.id})` }} />{r.c.name}<small>{r.v / P.total < 0.01 ? "under 1%" : `${Math.round((r.v / P.total) * 100)}%`} of spending</small></span>
                          <span className="track"><i style={{ width: `${(r.v / max) * 100}%`, background: `var(--c-${r.c.id})` }} /></span>
                          <span className="a">{CAD0.format(r.v)}<small>{d == null ? "" : Math.abs(d) < 10 ? "same as last month" : `${d > 0 ? "+" : "−"}${CAD0.format(Math.abs(d))} vs last month`}</small></span>
                        </button>
                        {open && (
                          <ul className="rows sub">{r.subs.map((x) => (
                            <li key={x.s}><div className="row"><span className="n">{x.s === "Uncategorized" ? "Not sorted yet" : x.s}</span><span className="track"><i style={{ width: `${(x.v / max) * 100}%`, background: `var(--c-${r.c.id})` }} /></span><span className="a">{CAD0.format(x.v)}</span></div></li>
                          ))}</ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
              <Insights P={P} TX={TX} recurring={recurring} aiOn={aiOn} sorting={sorting} onSort={sortWithClaude} />
            </div>
            <div className="grid2">
              <section className="card"><h2>Month by month</h2><p className="lead">Tap a month to look at it.{partial.size ? " Lighter bars are months your statements only partly cover." : ""}</p>
                <MonthBars data={months.map((m) => ({ m, v: Math.max(0, sum(base.spend.filter((t) => ym(t.date) === m))) }))} selected={cur} partial={partial} onPick={(m) => { setMonth(m); setLimit(25); }} onTip={setTip} />
              </section>
              <section className="card"><h2>Your cards</h2><p className="lead">Untick a card to leave it out of everything above.</p>
                {(() => {
                  const inPeriod = TX.filter((t) => !CAT[t.cat].excluded && (isAll || ym(t.date) === cur));
                  const cmax = Math.max(1, ...cards.map((c) => sum(inPeriod.filter((t) => t.card === c))));
                  return cards.map((c) => {
                    const v = sum(inPeriod.filter((t) => t.card === c));
                    const type = files.find((f) => f.parsed?.card === c)?.parsed?.type;
                    const on = !offCards.has(c);
                    return (
                      <button key={c} className="cardrow" type="button" aria-pressed={on} onClick={() => setOffCards((s) => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n; })}>
                        <span className="check" aria-hidden="true" />
                        <span className="body"><span className="top2"><span><b>{c}</b> <span className="muted small">{type === "credit" ? "credit" : "debit"}</span></span><span>{CAD0.format(v)}</span></span>
                          <span className="track" style={{ display: "block" }}><i style={{ width: `${Math.max(2, (v / cmax) * 100)}%`, background: "var(--teal)" }} /></span></span>
                      </button>
                    );
                  });
                })()}
              </section>
            </div>
            <Compare grid={monthGrid(TX, offCards)} partial={partial} />
            <Transactions TX={TX} cur={cur} offCards={offCards} q={q} setQ={(v) => { setQ(v); setLimit(25); }} fcat={fcat} setFcat={(v) => { setFcat(v); setLimit(25); }} limit={limit} more={() => setLimit((l) => l + 50)} onCategory={setCategory} />
            <details className="how"><summary>How finbuddy reads your statements</summary>
              <p>Each PDF is read in your browser. If you are signed in, the transactions found in it (not the PDF itself) are saved to your account, where only you can see them. Every line that starts with a date and ends with an amount becomes a transaction; for chequing accounts the running balance tells withdrawals from deposits. Paying off a credit card from your chequing account, and your pay, are not counted as spending, so nothing is counted twice. Categories come from a list of common Canadian shops; anything unknown can be sorted by Claude or by you. Scanned (photo) PDFs and French statements are not supported yet.</p>
            </details>
          </>
        )}
      </div></main>
      <Tooltip tip={tip} />
      <div id="toast" role="status" aria-live="polite" style={toast ? { opacity: 1 } : undefined}>{toast}</div>
    </div>
  );
}

type P = ReturnType<typeof summarizePeriod>;
type Rec = ReturnType<typeof findRecurring>;

function Hero({ P, months, partial, cur, nM, recurring, onMonth, onTip, onPickCat }: {
  P: P; months: string[]; partial: Set<string>; cur: string; nM: number; recurring: Rec; onMonth: (m: string) => void; onTip: (t: Tip | null) => void; onPickCat: (id: string) => void;
}) {
  const isAll = cur === "all";
  const pct = P.prevTotal ? ((P.total - P.prevTotal) / P.prevTotal) * 100 : null;
  const pm = P.prevMonth;
  const lines: ReactNode[] = [];
  const when = isAll ? "Over these months" : `In ${monthName(cur)}${partial.has(cur) ? " so far" : ""}`;
  const nCards = new Set(P.spend.map((t) => t.card)).size;
  lines.push(<>{when} you spent <b>{CAD0.format(P.total)}</b> across {nCards} card{nCards === 1 ? "" : "s"}{isAll && <>, about <b>{CAD0.format(P.total / nM)}</b> a month</>}
    {pct != null && pm && (Math.abs(pct) < 3 ? <>, about the same as {monthName(pm)}</> : <>, <b>{CAD0.format(Math.abs(P.total - P.prevTotal!))} {pct > 0 ? "more" : "less"}</b> than {monthName(pm)}</>)}.</>);
  if (P.ranked.length > 1) {
    const [a, b] = P.ranked;
    lines.push(<>Most of it went to <b>{a.c.name.toLowerCase()}</b> ({CAD0.format(a.v)}) and <b>{b.c.name.toLowerCase()}</b> ({CAD0.format(b.v)}), {Math.round(((a.v + b.v) / P.total) * 100)}% of the total.</>);
  }
  const ch = bigChanges(P, 1)[0];
  if (ch) lines.push(<>The biggest change was <b>{ch.c.name.toLowerCase()}</b>, {ch.diff > 0 ? "up" : "down"} {CAD0.format(Math.abs(ch.diff))} from last month.</>);
  if (P.income > 0) {
    const left = P.income - P.total;
    lines.push(left >= 0 ? <><b>{CAD0.format(P.income)}</b> came in, so you kept about <b>{CAD0.format(left)}</b>. Nice work.</> : <><b>{CAD0.format(P.income)}</b> came in, which is <b>{CAD0.format(-left)}</b> less than you spent.</>);
  }
  const rises = recurring.filter(isPriceRise);
  if (recurring.length) lines.push(<>{recurring.length} regular bills and subscriptions cost about <b>{CAD0.format(recurring.reduce((s, r) => s + r.last, 0))}</b> a month{rises[0] && <>; <b>{nice(rises[0].key)}</b> went up by {CAD.format(rises[0].last - rises[0].first)}</>}.</>);

  const rk = P.ranked.filter((r) => r.c.id !== "other");
  const slices: Slice[] = rk.slice(0, 6).map((r) => ({ id: r.c.id, name: r.c.name, v: r.v }));
  const rest = rk.slice(6).concat(P.ranked.filter((r) => r.c.id === "other")).reduce((s, r) => s + r.v, 0);
  if (rest > 0) slices.push({ id: "other", name: "Everything else", v: rest, rest: true });

  return (
    <section className="card hero" aria-labelledby="title">
      <div>
        <div className="tabs" role="group" aria-label="Choose a month">
          {months.map((m) => <button key={m} className="tab" type="button" aria-pressed={cur === m} onClick={() => onMonth(m)}>{monthLabel(m)}{partial.has(m) ? " (part)" : ""}</button>)}
          <button className="tab" type="button" aria-pressed={isAll} onClick={() => onMonth("all")}>All</button>
        </div>
        <p className="eyebrow">{isAll ? "Your money, all months" : partial.has(cur) ? "Your month so far" : "Your month in brief"}</p>
        <h1 id="title">{isAll ? `${monthLabel(months[0], true)} to ${monthLabel(months[months.length - 1], true)}` : monthLabel(cur, true)}</h1>
        <div className="big"><b>{CAD0.format(P.total)} spent</b>
          {pct != null && pm && (Math.abs(pct) < 3 ? <span className="pill flat">About the same as {monthName(pm)}</span>
            : <span className={`pill ${pct > 0 ? "watch" : "good"}`}>{pct > 0 ? "▲" : "▼"} {Math.abs(pct).toFixed(0)}% {pct > 0 ? "more" : "less"} than {monthName(pm)}</span>)}
        </div>
        <ul className="summary">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      </div>
      <div>
        <Donut slices={slices} total={P.total} onTip={onTip} onPick={onPickCat} />
        <ul className="dl">{slices.map((d) => <li key={d.id}><span className="sw" style={{ background: `var(--c-${d.id})` }} />{d.name}</li>)}</ul>
      </div>
    </section>
  );
}

function Tiles({ P, cur, partial, nM }: { P: P; cur: string; partial: Set<string>; nM: number }) {
  const isAll = cur === "all";
  const days = isAll ? 1 : partial.has(cur) ? Math.max(1, new Set(P.spend.map((t) => t.date)).size) : new Date(+cur.slice(0, 4), +cur.slice(5), 0).getDate();
  const left = P.income - P.total;
  const tiles = [
    { tone: "t-teal", icon: "wallet" as const, l: isAll ? "Monthly average" : "Daily average", v: CAD0.format(isAll ? P.total / nM : P.total / days), d: isAll ? "spent per month" : "spent per day" },
    { tone: "t-sky", icon: "inflow" as const, l: "Money in", v: CAD0.format(P.income), d: "pay and other deposits" },
    { tone: left >= 0 ? "t-good" : "t-peach", icon: "piggy" as const, l: left >= 0 ? "Left over" : "Overspent", v: CAD0.format(Math.abs(left)),
      d: P.income > 0 ? (left >= 0 ? `${Math.round((left / P.income) * 100)}% of what came in` : "spending was more than income") : "add a chequing statement to see this" },
  ];
  return (
    <div className="tiles">
      {tiles.map((t) => <div key={t.l} className="card tile"><Icon name={t.icon} tone={t.tone} /><div><div className="l">{t.l}</div><div className="v">{t.v}</div><div className="d">{t.d}</div></div></div>)}
    </div>
  );
}

function Insights({ P, TX, recurring, aiOn, sorting, onSort }: { P: P; TX: Txn[]; recurring: Rec; aiOn: boolean; sorting: boolean; onSort: () => void }) {
  const items: ReactNode[] = [];
  for (const r of recurring.filter(isPriceRise).slice(0, 2))
    items.push(<li key={`rise-${r.key}`}><Icon name="tag" tone="t-alert" /><div><p><b>{nice(r.key)} raised its price</b> from {CAD.format(r.first)} to {CAD.format(r.last)}. Worth checking if you still use it.</p></div></li>);
  for (const x of bigChanges(P))
    items.push(x.diff > 0
      ? <li key={`ch-${x.c.id}`}><Icon name="up" tone="t-peach" /><div><p><b>{x.c.name}</b> went up {CAD0.format(x.diff)} compared with {monthName(P.prevMonth!)}.</p></div></li>
      : <li key={`ch-${x.c.id}`}><Icon name="down" tone="t-good" /><div><p><b>{x.c.name}</b> went down {CAD0.format(-x.diff)} compared with {monthName(P.prevMonth!)}. Well done.</p></div></li>);
  if (recurring.length)
    items.push(<li key="subs"><Icon name="repeat" tone="t-teal" /><div><p><b>Regular bills and subscriptions</b>, about {CAD0.format(recurring.reduce((s, r) => s + r.last, 0))} a month:</p>
      <ul className="subs">{recurring.slice(0, 8).map((r) => <li key={r.key}><span>{nice(r.key)}</span><span className={`a${isPriceRise(r) ? " alert" : ""}`}>{CAD.format(r.last)}{isPriceRise(r) ? " ▲" : ""}</span></li>)}</ul></div></li>);
  const tr = P.spend.filter((t) => t.cat === "travel");
  if (tr.length) {
    const w = sum(tr.filter((t) => t.sub === "Work"));
    items.push(<li key="travel"><Icon name="plane" tone="t-sky" /><div><p><b>Travel: {CAD0.format(sum(tr))}</b>{w ? `, ${CAD0.format(w)} of it for work` : ""}. Trips count as leisure until you mark work trips in the transactions list.</p></div></li>);
  }
  const un = TX.filter((t) => t.sub === "Uncategorized");
  if (un.length)
    items.push(<li key="unsorted"><Icon name="spark" tone="t-sky" /><div><p><b>{un.length} purchases</b> are not sorted yet.</p>
      {aiOn ? <button className="btn" type="button" style={{ marginTop: 8 }} disabled={sorting} onClick={onSort}>{sorting ? "Claude is sorting…" : "Sort them with Claude"}</button> : <p className="small muted">Pick a category for them in the transactions list.</p>}</div></li>);
  if (!items.length) items.push(<li key="calm"><Icon name="leaf" tone="t-good" /><div><p>Nothing unusual this month. Add another month of statements to see trends.</p></div></li>);
  return <section className="card"><h2>Good to know</h2><p className="lead">Things we noticed, in plain words.</p><ul className="ins">{items}</ul></section>;
}

const label = (c: string, s: string) => (c === "other" && s === "Uncategorized" ? "Not sorted yet" : s);

function Transactions({ TX, cur, offCards, q, setQ, fcat, setFcat, limit, more, onCategory }: {
  TX: Txn[]; cur: string; offCards: Set<string>; q: string; setQ: (v: string) => void; fcat: string; setFcat: (v: string) => void; limit: number; more: () => void; onCategory: (key: string, v: string) => void;
}) {
  const ql = q.toLowerCase();
  const rows = TX.filter((t) => !offCards.has(t.card) && (cur === "all" || ym(t.date) === cur) && (!fcat || t.cat === fcat) && (!ql || t.desc.toLowerCase().includes(ql)))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.amount - a.amount));
  return (
    <details className="card more"><summary>All transactions ({rows.length})</summary><div className="in">
      <div className="tools">
        <input type="search" placeholder="Search a shop or merchant" aria-label="Search merchants" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Filter by category" value={fcat} onChange={(e) => setFcat(e.target.value)}>
          <option value="">All categories</option>{CATS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div style={{ overflowX: "auto" }}><table className="stack"><thead><tr><th>Date</th><th>Where</th><th>Card</th><th>Category</th><th className="amt">Amount</th></tr></thead>
        <tbody>
          {rows.slice(0, limit).map((t) => (
            <tr key={t.id} style={CAT[t.cat].excluded ? { opacity: 0.6 } : undefined}>
              <td className="dt" data-l="Date">{shortDate(t.date)}</td>
              <td data-l="Where">{t.desc}</td>
              <td className="small muted" data-l="Card">{t.card}</td>
              <td data-l="Category">
                <select aria-label={`Category for ${t.desc}`} value={`${t.cat}|${t.sub}`} onChange={(e) => onCategory(t.key, e.target.value)}>
                  {CATS.map((c) => <optgroup key={c.id} label={c.name}>{c.subs.map((s) => <option key={s} value={`${c.id}|${s}`}>{c.excluded ? label(c.id, s) : `${c.name} › ${label(c.id, s)}`}</option>)}</optgroup>)}
                </select>
                {t.src === "none" && <span className="tag">guess</span>}
              </td>
              <td className="amt" data-l="Amount">{t.amount < 0 ? "−" : ""}{CAD.format(Math.abs(t.amount))}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={5} className="muted">No transactions match.</td></tr>}
        </tbody></table></div>
      {rows.length > limit && <p><button className="btn" type="button" onClick={more}>Show more</button></p>}
      <p className="small muted">Change a category and every purchase from that shop follows. Your choice is remembered in this browser.</p>
    </div></details>
  );
}
