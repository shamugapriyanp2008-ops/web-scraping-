import type { DataRecord } from '../types';

interface PairPlotChartProps {
  records: DataRecord[];
  columns: string[];
}

export function PairPlotChart({ records, columns }: PairPlotChartProps) {
  const cols = columns.slice(0, 4);
  if (cols.length < 2) {
    return (
      <div className="h-60 flex items-center justify-center text-xs text-slate-400">
        Select at least 2 numeric columns to render a multivariate pair plot.
      </div>
    );
  }

  const n = cols.length;
  const cellSize = 132;
  const gap = 12;
  const labelMargin = 38;
  const totalW = labelMargin + n * cellSize + (n - 1) * gap + 12;
  const totalH = labelMargin + n * cellSize + (n - 1) * gap + 12;

  const colRanges = new Map<string, { min: number; max: number; values: number[] }>();
  for (const col of cols) {
    const vals = records
      .map((r) => r[col])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const min = vals.length ? Math.min(...vals) : 0;
    const max = vals.length ? Math.max(...vals) : 1;
    colRanges.set(col, { min, max: max === min ? min + 1 : max, values: vals });
  }

  const sampleRecords = records.length > 220 ? records.slice(0, 220) : records;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${totalW} ${totalH}`}
        className="w-full max-w-[680px] h-auto block mx-auto"
        role="img"
        aria-label="Multivariate pair plot matrix"
      >
        {/* Top column labels */}
        {cols.map((col, j) => (
          <text
            key={`top-${col}`}
            x={labelMargin + j * (cellSize + gap) + cellSize / 2}
            y={18}
            textAnchor="middle"
            fontSize={10.5}
            fontWeight={600}
            fontFamily="JetBrains Mono, monospace"
            fill="#334155"
          >
            {col.length > 14 ? `${col.slice(0, 13)}…` : col}
          </text>
        ))}

        {cols.map((rowCol, i) => {
          const rowRange = colRanges.get(rowCol)!;
          const cellY = labelMargin + i * (cellSize + gap);

          return (
            <g key={`row-${rowCol}`}>
              {/* Left row label */}
              <text
                x={14}
                y={cellY + cellSize / 2}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={600}
                fontFamily="JetBrains Mono, monospace"
                fill="#334155"
                transform={`rotate(-90 14 ${cellY + cellSize / 2})`}
              >
                {rowCol.length > 14 ? `${rowCol.slice(0, 13)}…` : rowCol}
              </text>

              {cols.map((colCol, j) => {
                const colRange = colRanges.get(colCol)!;
                const cellX = labelMargin + j * (cellSize + gap);
                const innerPad = 10;
                const inner = cellSize - innerPad * 2;

                if (i === j) {
                  // Diagonal histogram
                  const bins = 8;
                  const counts = new Array<number>(bins).fill(0);
                  const span = colRange.max - colRange.min;
                  for (const v of colRange.values) {
                    let b = Math.floor(((v - colRange.min) / span) * bins);
                    if (b >= bins) b = bins - 1;
                    if (b < 0) b = 0;
                    counts[b] += 1;
                  }
                  const maxC = Math.max(1, ...counts);
                  const bw = inner / bins;
                  return (
                    <g key={`diag-${i}`}>
                      <rect
                        x={cellX}
                        y={cellY}
                        width={cellSize}
                        height={cellSize}
                        rx={4}
                        fill="#f8fafc"
                        stroke="#e2e8f0"
                      />
                      {counts.map((c, bIdx) => {
                        const bh = (c / maxC) * (inner - 6);
                        return (
                          <rect
                            key={`b-${bIdx}`}
                            x={cellX + innerPad + bIdx * bw + 1}
                            y={cellY + innerPad + inner - bh}
                            width={Math.max(1, bw - 2)}
                            height={bh}
                            rx={1}
                            fill="#334155"
                            fillOpacity={0.85}
                          />
                        );
                      })}
                    </g>
                  );
                }

                // Off-diagonal scatter plot
                const spanX = colRange.max - colRange.min;
                const spanY = rowRange.max - rowRange.min;
                return (
                  <g key={`cell-${i}-${j}`}>
                    <rect
                      x={cellX}
                      y={cellY}
                      width={cellSize}
                      height={cellSize}
                      rx={4}
                      fill="#ffffff"
                      stroke="#e2e8f0"
                    />
                    {sampleRecords.map((rec, rIdx) => {
                      const vx = rec[colCol];
                      const vy = rec[rowCol];
                      if (typeof vx !== 'number' || typeof vy !== 'number' || !Number.isFinite(vx) || !Number.isFinite(vy)) {
                        return null;
                      }
                      const px = cellX + innerPad + ((vx - colRange.min) / spanX) * inner;
                      const py = cellY + innerPad + inner - ((vy - rowRange.min) / spanY) * inner;
                      return (
                        <circle
                          key={`pt-${rIdx}`}
                          cx={px}
                          cy={py}
                          r={2.3}
                          fill="#1d4ed8"
                          fillOpacity={0.55}
                        />
                      );
                    })}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
