import { useEffect, useRef, useState } from "react";

export interface BarDatum {
  key: string;
  label: string;
  value: number;
}

const HEIGHT = 220;
const PAD = { top: 12, right: 8, bottom: 26, left: 52 };

function niceMax(value: number): number {
  if (value <= 0) return 4;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const steps = [1, 2, 2.5, 5, 10];
  for (const step of steps) if (value <= step * exp) return step * exp;
  return 10 * exp;
}

/** Axis top and tick step; counts get whole-number ticks (no "0, 0, 1, 1, 1"). */
function scale(value: number, integer: boolean): { max: number; step: number } {
  if (!integer) {
    const max = niceMax(value);
    return { max, step: max / 4 };
  }
  const raw = Math.max(1, Math.ceil(value / 4));
  const exp = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 5, 10].map((m) => m * exp).find((s) => s >= raw) ?? 10 * exp;
  return { max: step * 4, step };
}

/** Single-series bar chart: one hue, 4px rounded data end, recessive grid, hover tooltip, table fallback. */
export function BarChart({ data, format, axisFormat, color = "var(--brand)", title, integer = false }: {
  data: BarDatum[];
  integer?: boolean;
  format: (value: number) => string;
  axisFormat?: (value: number) => string;
  color?: string;
  title: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => entry && setWidth(Math.max(280, entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { max, step } = scale(Math.max(...data.map((d) => d.value), 0), integer);
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const slot = plotW / Math.max(data.length, 1);
  const gap = 2;
  const barW = Math.max(2, Math.min(28, slot - gap));
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const ticks = [0, step, step * 2, step * 3, step * 4];
  const labelEvery = Math.ceil(data.length / Math.max(2, Math.floor(plotW / 56)));
  const axis = axisFormat ?? format;
  const active = hover !== null ? data[hover] : null;

  return (
    <div ref={wrap} style={{ position: "relative" }}>
      <svg width={width} height={HEIGHT} role="img" aria-label={title} style={{ display: "block" }}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke="var(--border)" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--text-3)" className="tabular">
              {axis(tick)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = PAD.left + i * slot + (slot - barW) / 2;
          const top = y(d.value);
          const h = PAD.top + plotH - top;
          const r = Math.min(4, barW / 2, h);
          const path =
            h <= 0
              ? ""
              : `M${x},${top + h} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${top + h} Z`;
          return (
            <g key={d.key}>
              {hover === i && <rect x={PAD.left + i * slot} y={PAD.top} width={slot} height={plotH} fill="var(--surface-2)" />}
              {path && <path d={path} fill={color} opacity={hover === null || hover === i ? 1 : 0.55} />}
              {i % labelEvery === 0 && (
                <text x={x + barW / 2} y={HEIGHT - 8} textAnchor="middle" fontSize={11} fill="var(--text-3)">
                  {d.label}
                </text>
              )}
              <rect
                x={PAD.left + i * slot}
                y={PAD.top}
                width={slot}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              />
            </g>
          );
        })}
        <line x1={PAD.left} x2={width - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} stroke="var(--border-strong)" />
      </svg>
      {active && hover !== null && (
        <div
          role="tooltip"
          style={{
            position: "absolute",
            top: Math.max(0, y(active.value) - 54),
            left: Math.min(width - 150, Math.max(0, PAD.left + hover * slot + slot / 2 - 70)),
            width: 140,
            padding: "8px 10px",
            borderRadius: 8,
            background: "var(--surface)",
            boxShadow: "var(--shadow-2), 0 0 0 1px var(--border)",
            pointerEvents: "none",
            fontSize: 12.5,
          }}
        >
          <div className="muted">{active.label}</div>
          <div className="tabular" style={{ fontWeight: 700, fontSize: 14 }}>
            {format(active.value)}
          </div>
        </div>
      )}
    </div>
  );
}

export function DataTable({ data, format, valueLabel }: { data: BarDatum[]; format: (v: number) => string; valueLabel: string }) {
  return (
    <div className="table-wrap" style={{ maxHeight: 240, overflowY: "auto" }}>
      <table className="table">
        <thead>
          <tr>
            <th>Sana</th>
            <th className="num">{valueLabel}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <td>{d.label}</td>
              <td className="num">{format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
