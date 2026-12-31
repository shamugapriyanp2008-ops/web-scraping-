import type { OutlierSummary } from '../types';

interface BoxPlotChartProps {
  summaries: OutlierSummary[];
  height?: number;
}

function formatTick(val: number): string {
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (Math.abs(val) >= 1_000) return `${(val / 1_000).toFixed(1)}k`;
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

export function BoxPlotChart({ summaries, height = 270 }: BoxPlotChartProps) {
  if (summaries.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-slate-400">
        No numeric columns available for box plot visualization.
      </div>
    );
  }

  const width = 640;
  const padLeft = 110;
  const padRight = 32;
  const padTop = 18;
  const padBottom = 26;
  const rowH = Math.max(40, Math.min(58, (height - padTop - padBottom) / summaries.length));
  const svgH = Math.max(height, padTop + padBottom + rowH * summaries.length);
  const plotW = width - padLeft - padRight;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${svgH}`}
        className="w-full h-auto block"
        role="img"
        aria-label="Horizontal box plots with IQR whiskers and outliers"
      >
        {summaries.map((item, idx) => {
          const cy = padTop + idx * rowH + rowH / 2;
          const domainMin = Math.min(item.min, item.whiskerLow);
          const domainMax = Math.max(item.max, item.whiskerHigh);
          const span = domainMax - domainMin || 1;
          const scaleX = (v: number) => padLeft + ((v - domainMin) / span) * plotW;

          const xWL = scaleX(item.whiskerLow);
          const xWH = scaleX(item.whiskerHigh);
          const xQ1 = scaleX(item.q1);
          const xMed = scaleX(item.median);
          const xQ3 = scaleX(item.q3);
          const boxH = Math.min(22, rowH * 0.5);

          return (
            <g key={item.column}>
              {/* Track background */}
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={cy}
                y2={cy}
                stroke="#f1f5f9"
                strokeWidth={1}
              />
              {/* Label */}
              <text
                x={padLeft - 10}
                y={cy + 4}
                textAnchor="end"
                fontSize={11}
                fontFamily="JetBrains Mono, monospace"
                fill="#334155"
              >
                {item.column.length > 13 ? `${item.column.slice(0, 12)}…` : item.column}
              </text>
              {/* Whisker line */}
              <line x1={xWL} x2={xWH} y1={cy} y2={cy} stroke="#64748b" strokeWidth={1.5} />
              <line x1={xWL} x2={xWL} y1={cy - 6} y2={cy + 6} stroke="#64748b" strokeWidth={1.5} />
              <line x1={xWH} x2={xWH} y1={cy - 6} y2={cy + 6} stroke="#64748b" strokeWidth={1.5} />
              {/* IQR Box */}
              <rect
                x={xQ1}
                y={cy - boxH / 2}
                width={Math.max(2, xQ3 - xQ1)}
                height={boxH}
                rx={2}
                fill="#dbeafe"
                stroke="#1d4ed8"
                strokeWidth={1.5}
              >
                <title>
                  {`${item.column}: Min ${item.min} · Q1 ${item.q1} · Median ${item.median} · Q3 ${item.q3} · Max ${item.max} · Outliers ${item.outlierCount}`}
                </title>
              </rect>
              {/* Median line */}
              <line
                x1={xMed}
                x2={xMed}
                y1={cy - boxH / 2}
                y2={cy + boxH / 2}
                stroke="#0f172a"
                strokeWidth={2.2}
              />
              {/* Outliers */}
              {item.outlierValues.map((val, oIdx) => (
                <circle
                  key={`${item.column}-o-${oIdx}`}
                  cx={scaleX(val)}
                  cy={cy}
                  r={3}
                  fill="#dc2626"
                  fillOpacity={0.8}
                >
                  <title>{`${item.column} outlier: ${val}`}</title>
                </circle>
              ))}
              {/* Min / Max ticks per row */}
              <text x={padLeft} y={cy + boxH / 2 + 11} fontSize={9} fill="#94a3b8" fontFamily="JetBrains Mono, monospace">
                {formatTick(domainMin)}
              </text>
              <text
                x={width - padRight}
                y={cy + boxH / 2 + 11}
                textAnchor="end"
                fontSize={9}
                fill="#94a3b8"
                fontFamily="JetBrains Mono, monospace"
              >
                {formatTick(domainMax)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
