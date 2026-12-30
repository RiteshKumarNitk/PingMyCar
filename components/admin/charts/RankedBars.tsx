"use client";

import { useState } from "react";
import type { RankedRow } from "@/lib/admin/analytics";

/**
 * Ranked horizontal bars, largest first, one hue. Each bar carries its count
 * at the tip; hover or focus a row for its share of [total]. The table below
 * repeats every number.
 */
export function RankedBars({
  rows,
  total,
  countLabel,
  empty,
}: {
  rows: RankedRow[];
  /** What the shares are of; defaults to the sum of the rows. */
  total?: number;
  /** Column heading in the table view, e.g. "Conversations". */
  countLabel: string;
  empty: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  if (rows.length === 0) return <p className="py-6 text-sm text-muted-foreground">{empty}</p>;

  const max = Math.max(...rows.map((r) => r.value));
  const whole = total ?? rows.reduce((t, r) => t + r.value, 0);
  const share = (v: number) => (whole > 0 ? `${Math.round((v / whole) * 100)}%` : "—");

  return (
    <div>
      <ul className="space-y-2.5" onPointerLeave={() => setActive(null)}>
        {rows.map((r, i) => (
          <li
            key={r.label}
            tabIndex={0}
            aria-label={`${r.label}: ${r.value.toLocaleString("en-IN")}, ${share(r.value)} of all`}
            onPointerEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            className="relative grid gap-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <span className="text-sm">{r.label}</span>
            <span className="flex items-center gap-2">
              <span
                aria-hidden
                className={active === i ? "h-3 shrink-0 rounded-r-[4px] bg-primary/70" : "h-3 shrink-0 rounded-r-[4px] bg-primary"}
                style={{ width: `calc((100% - 3.5rem) * ${r.value / max})`, minWidth: 2 }}
              />
              <span className="text-sm font-medium tabular-nums">{r.value.toLocaleString("en-IN")}</span>
            </span>
            {active === i && (
              <span
                role="status"
                className="pointer-events-none absolute right-0 -top-1 z-10 -translate-y-full whitespace-nowrap rounded-md border border-border bg-card px-2.5 py-1.5 text-xs shadow-[var(--shadow-raised)]"
              >
                <span className="font-semibold text-foreground">{share(r.value)}</span>
                <span className="text-muted-foreground"> of all</span>
              </span>
            )}
          </li>
        ))}
      </ul>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Show as table</summary>
        <div className="mt-2 overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-1.5 font-medium">Name</th>
                <th scope="col" className="px-3 py-1.5 text-right font-medium">{countLabel}</th>
                <th scope="col" className="px-3 py-1.5 text-right font-medium">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.label}>
                  <td className="px-3 py-1.5">{r.label}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{r.value.toLocaleString("en-IN")}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{share(r.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
