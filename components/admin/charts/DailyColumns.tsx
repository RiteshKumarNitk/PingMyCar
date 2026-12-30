"use client";

import { useId, useState, type KeyboardEvent } from "react";
import type { DailyPoint } from "@/lib/admin/analytics";

/**
 * One series, one column per India day. Hover or focus a day to read it;
 * arrow keys move between days. The same numbers are in the table below the
 * chart, so nothing depends on hovering.
 */

const PLOT_HEIGHT = 140;

/** 1, 2, 5, 10, 20, 50… — the smallest step that splits [max] into at most 4. */
function niceStep(max: number): number {
  const raw = Math.max(1, max / 4);
  const pow = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 5, 10]) if (m * pow >= raw) return m * pow;
  return 10 * pow;
}

function dayLabel(day: string, withWeekday = false): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(withWeekday ? { weekday: "short" } : {}),
    timeZone: "UTC",
  });
}

export function DailyColumns({
  points,
  unit,
  unitPlural,
}: {
  points: DailyPoint[];
  /** "conversation" — read as "3 conversations" in the tooltip. */
  unit: string;
  unitPlural: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const tableId = useId();
  const n = points.length;
  const max = Math.max(0, ...points.map((p) => p.value));
  const step = niceStep(max);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const radius = n > 45 ? 2 : 4;
  const xLabels = [0, Math.floor((n - 1) / 2), n - 1].filter((i, k, a) => a.indexOf(i) === k);
  const count = (v: number) => `${v.toLocaleString("en-IN")} ${v === 1 ? unit : unitPlural}`;

  function onKey(e: KeyboardEvent) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const d = e.key === "ArrowRight" ? 1 : -1;
      setActive((a) => Math.min(n - 1, Math.max(0, (a ?? (d > 0 ? -1 : n)) + d)));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setActive(e.key === "Home" ? 0 : n - 1);
    } else if (e.key === "Escape") {
      setActive(null);
    }
  }

  const current = active === null ? null : points[active];

  return (
    <div>
      <div className="flex gap-2">
        {/* Y axis */}
        <div className="relative w-8 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground" style={{ height: PLOT_HEIGHT }} aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2 leading-none" style={{ top: `${(1 - t / top) * 100}%` }}>
              {t.toLocaleString("en-IN")}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div
            role="group"
            tabIndex={0}
            aria-label={`Per day, ${dayLabel(points[0].day)} to ${dayLabel(points[n - 1].day)}. Use the arrow keys to read each day.`}
            aria-describedby={tableId}
            onKeyDown={onKey}
            onBlur={() => setActive(null)}
            onPointerLeave={() => setActive(null)}
            className="relative rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            style={{ height: PLOT_HEIGHT }}
          >
            {/* Grid: solid hairlines, baseline a step darker */}
            {ticks.map((t) => (
              <div
                key={t}
                aria-hidden
                className={t === 0 ? "absolute inset-x-0 h-px bg-muted-foreground/40" : "absolute inset-x-0 h-px bg-border"}
                style={{ top: `${(1 - t / top) * 100}%` }}
              />
            ))}

            <div className="absolute inset-0 flex">
              {points.map((p, i) => (
                <div
                  key={p.day}
                  className="relative flex h-full flex-1 items-end justify-center px-px"
                  onPointerEnter={() => setActive(i)}
                >
                  {p.value > 0 && (
                    <div
                      className={active === i ? "w-3/5 max-w-6 bg-primary/70" : "w-3/5 max-w-6 bg-primary"}
                      style={{
                        height: `${(p.value / top) * 100}%`,
                        borderTopLeftRadius: radius,
                        borderTopRightRadius: radius,
                      }}
                    />
                  )}
                </div>
              ))}
            </div>

            {current && active !== null && (
              <div
                role="status"
                className="pointer-events-none absolute -top-2 z-10 whitespace-nowrap rounded-md border border-border bg-card px-2.5 py-1.5 text-xs shadow-[var(--shadow-raised)]"
                style={{
                  left: `${((active + 0.5) / n) * 100}%`,
                  transform: `translate(${active < n / 4 ? "-10%" : active > (3 * n) / 4 ? "-90%" : "-50%"}, -100%)`,
                }}
              >
                <span className="block text-sm font-semibold text-foreground">{count(current.value)}</span>
                <span className="text-muted-foreground">{dayLabel(current.day, true)}</span>
              </div>
            )}
          </div>

          {/* X axis: first, middle and last day */}
          <div className="relative mt-1.5 h-4 text-[11px] text-muted-foreground" aria-hidden>
            {xLabels.map((i) => (
              <span
                key={i}
                className="absolute whitespace-nowrap"
                style={
                  i === 0
                    ? { left: 0 }
                    : i === n - 1
                      ? { right: 0 }
                      : { left: `${((i + 0.5) / n) * 100}%`, transform: "translateX(-50%)" }
                }
              >
                {dayLabel(points[i].day)}
              </span>
            ))}
          </div>
        </div>
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Show as table</summary>
        <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-border">
          <table id={tableId} className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-1.5 font-medium">Day</th>
                <th scope="col" className="px-3 py-1.5 text-right font-medium">{unitPlural[0].toUpperCase() + unitPlural.slice(1)}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {points.map((p) => (
                <tr key={p.day}>
                  <td className="px-3 py-1.5">{dayLabel(p.day, true)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{p.value.toLocaleString("en-IN")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
