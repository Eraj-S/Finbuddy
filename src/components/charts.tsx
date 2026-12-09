"use client";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { CAD, CAD0, monthLabel } from "../lib/format";

/** Measure an element so SVG charts can draw at its real pixel size. */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

export interface Tip { x: number; y: number; html: ReactNode }

export function Tooltip({ tip }: { tip: Tip | null }) {
  return (
    <div id="tip" role="tooltip" style={tip ? { opacity: 1, left: tip.x + 14, top: tip.y + 14 } : undefined}>
      {tip?.html}
    </div>
  );
}

function arc(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) {
  const p = (r: number, a: number) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const L = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
  return `M${x0},${y0}A${r1},${r1} 0 ${L} 1 ${x1},${y1}L${x2},${y2}A${r0},${r0} 0 ${L} 0 ${x3},${y3}Z`;
}

export interface Slice { id: string; name: string; v: number; rest?: boolean }

export function Donut({ slices, total, onTip, onPick }: { slices: Slice[]; total: number; onTip: (t: Tip | null) => void; onPick: (id: string) => void }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const cx = w / 2, cy = h / 2, r1 = Math.min(w, h) / 2 - 4, r0 = r1 * 0.64;
  const gap = slices.length > 1 ? 0.012 : 0;
  let a = 0;
  const top = slices[0];
  return (
    <div className="fig donut" ref={ref}>
      <svg role="img" aria-label="Share of spending by category" onMouseLeave={() => onTip(null)}>
        {w > 0 && total > 0 &&
          slices.map((d) => {
            const sw = (d.v / total) * Math.PI * 2;
            const path = sw > 0.002 ? arc(cx, cy, r0, r1, a + gap, a + sw - gap) : null;
            a += sw;
            return path ? (
              <path key={d.id} d={path} fill={`var(--c-${d.id})`} style={{ cursor: d.rest ? "default" : "pointer" }}
                onMouseMove={(e: MouseEvent) => onTip({ x: e.clientX, y: e.clientY, html: <><b>{d.name}</b><br />{CAD.format(d.v)} · {Math.round((d.v / total) * 100)}%</> })}
                onClick={() => !d.rest && onPick(d.id)} />
            ) : null;
          })}
        {w > 0 && top && (
          <>
            <text x={cx} y={cy + 4} textAnchor="middle" fontFamily="Nunito,sans-serif" fontWeight={800} fontSize={Math.max(24, r0 * 0.42)} fill="var(--ink)">
              {Math.round((top.v / total) * 100)}%
            </text>
            <text x={cx} y={cy + 28} textAnchor="middle" fontSize={14} fill="var(--mute)">went to {top.name.toLowerCase()}</text>
          </>
        )}
      </svg>
    </div>
  );
}

export function MonthBars({ data, selected, partial, onPick, onTip }: {
  data: { m: string; v: number }[]; selected: string; partial: Set<string>; onPick: (m: string) => void; onTip: (t: Tip | null) => void;
}) {
  const [ref, { w: W, h: H }] = useSize<HTMLDivElement>();
  const T = 26, B = 28, ih = H - T - B;
  const mx = Math.max(1, ...data.map((d) => d.v));
  const bw = W / Math.max(1, data.length), w = Math.min(84, bw * 0.6);
  const full = data.filter((d) => !partial.has(d.m));
  const av = full.length ? full.reduce((s, d) => s + d.v, 0) / full.length : 0;
  return (
    <div className="fig bars" ref={ref}>
      <svg role="img" aria-label="Total spending per month" onMouseLeave={() => onTip(null)}>
        {W > 0 && data.map((d, i) => {
          const x = bw * i + (bw - w) / 2, h = (d.v / mx) * ih, y = T + ih - h, r = Math.min(10, h / 2);
          const sel = selected === d.m, part = partial.has(d.m);
          const fill = sel || selected === "all" ? "var(--teal)" : part ? "var(--teal-soft)" : "var(--bar)";
          return (
            <g key={d.m} style={{ cursor: "pointer" }} onClick={() => onPick(sel ? "all" : d.m)}
              onMouseMove={(e) => onTip({ x: e.clientX, y: e.clientY, html: <><b>{monthLabel(d.m, true)}{part ? " (partial)" : ""}</b><br />{CAD.format(d.v)}</> })}>
              <rect x={bw * i} y={0} width={bw} height={H} fill="transparent" />
              <path d={`M${x},${T + ih} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${T + ih} Z`} fill={fill}
                {...(part && !sel ? { stroke: "var(--bar)", strokeDasharray: "4 3" } : {})} />
              <text x={x + w / 2} y={y - 8} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--ink)">
                {W < 420 && data.length > 4 ? `$${(d.v / 1000).toFixed(1)}k` : CAD0.format(d.v)}
              </text>
              <text x={x + w / 2} y={H - 6} textAnchor="middle" fontSize={13} fontWeight={sel ? 800 : 600} fill={sel ? "var(--ink)" : "var(--mute)"}>{monthLabel(d.m)}</text>
            </g>
          );
        })}
        {W > 0 && <line x1={0} x2={W} y1={T + ih} y2={T + ih} stroke="var(--line)" />}
        {W > 0 && av > 0 && full.length > 1 && (
          <g pointerEvents="none">
            <line x1={0} x2={W} y1={T + ih - (av / mx) * ih} y2={T + ih - (av / mx) * ih} stroke="var(--peach)" strokeWidth={1.5} strokeDasharray="5 4" />
            <text x={W - 2} y={T + ih - (av / mx) * ih - 6} textAnchor="end" fontSize={12} fill="var(--watch)" fontWeight={700}>average {CAD0.format(av)}</text>
          </g>
        )}
      </svg>
    </div>
  );
}
