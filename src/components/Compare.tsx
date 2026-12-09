"use client";
import type { MonthGrid } from "../lib/analyze";
import { CAD0, monthLabel } from "../lib/format";

/** Categories down the side, months across: how each kind of spending moved month to month. */
export function Compare({ grid, partial }: { grid: MonthGrid; partial: Set<string> }) {
  const { months, rows, totals } = grid;
  if (months.length < 2) return null;
  const last = months.length - 1;
  // Compare the latest fully covered month with the one before it.
  const li = partial.has(months[last]) && last >= 2 ? last - 1 : last;
  const change = (vals: number[]) => vals[li] - vals[li - 1];
  const cell = (d: number) =>
    Math.abs(d) < 10 ? <span className="muted">about the same</span>
      : <span className={d > 0 ? "up" : "down"}>{d > 0 ? "▲" : "▼"} {CAD0.format(Math.abs(d))}</span>;
  return (
    <section className="card compare">
      <h2>Month against month</h2>
      <p className="lead">
        Each category side by side. The last column compares {monthLabel(months[li], true)} with {monthLabel(months[li - 1], true)}.
        {partial.size ? " Months marked “part” are only partly covered by your statements." : ""}
      </p>
      <div style={{ overflowX: "auto" }}>
        <table className="stack">
          <thead>
            <tr><th>Category</th>{months.map((m) => <th key={m} className="amt">{monthLabel(m)}{partial.has(m) ? " (part)" : ""}</th>)}<th className="amt">Change</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const max = Math.max(...r.values);
              return (
                <tr key={r.c.id}>
                  <td data-l="Category"><span className="sw" style={{ background: `var(--c-${r.c.id})` }} />{r.c.name}</td>
                  {r.values.map((v, i) => (
                    <td key={months[i]} className="amt" data-l={monthLabel(months[i])}
                      style={v > 0 && v === max && max > 0 ? { fontWeight: 700 } : undefined}>{v ? CAD0.format(v) : "–"}</td>
                  ))}
                  <td className="amt" data-l="Change">{cell(change(r.values))}</td>
                </tr>
              );
            })}
            <tr className="total">
              <td data-l="Category"><b>Total</b></td>
              {totals.map((v, i) => <td key={months[i]} className="amt" data-l={monthLabel(months[i])}><b>{CAD0.format(v)}</b></td>)}
              <td className="amt" data-l="Change"><b>{cell(change(totals))}</b></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
