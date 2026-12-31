import { useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { exportContainerSvgAsPng } from '../lib/exporter';
import type { DataRecord, EDAResult } from '../types';
import { BoxPlotChart } from './BoxPlotChart';
import { PairPlotChart } from './PairPlotChart';

interface ChartsViewProps {
  records: DataRecord[];
  columns: string[];
  eda: EDAResult;
}

const CHART_PALETTE = [
  '#1d4ed8',
  '#0f766e',
  '#d97706',
  '#334155',
  '#dc2626',
  '#0284c7',
  '#65a30d',
  '#4f46e5',
];

function correlationColor(r: number): { bg: string; text: string } {
  const clamped = Math.max(-1, Math.min(1, r));
  if (clamped >= 0.7) return { bg: 'bg-blue-700', text: 'text-white' };
  if (clamped >= 0.4) return { bg: 'bg-blue-500', text: 'text-white' };
  if (clamped >= 0.15) return { bg: 'bg-blue-100', text: 'text-blue-950' };
  if (clamped <= -0.7) return { bg: 'bg-red-700', text: 'text-white' };
  if (clamped <= -0.4) return { bg: 'bg-red-500', text: 'text-white' };
  if (clamped <= -0.15) return { bg: 'bg-red-100', text: 'text-red-950' };
  return { bg: 'bg-slate-100', text: 'text-slate-700' };
}

function shorten(str: string, max = 18): string {
  return str.length > max ? `${str.slice(0, max - 1)}…` : str;
}

function PngDownloadButton({
  targetRef,
  filename,
}: {
  targetRef: React.RefObject<HTMLDivElement | null>;
  filename: string;
}) {
  return (
    <button
      type="button"
      onClick={() => exportContainerSvgAsPng(targetRef.current, filename)}
      title="Download chart as PNG"
      aria-label={`Download ${filename} as PNG`}
      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-50 hover:text-slate-900 transition-colors shrink-0 whitespace-nowrap"
    >
      <Download className="w-3 h-3" />
      PNG
    </button>
  );
}

export function ChartsView({ records, columns, eda }: ChartsViewProps) {
  const numCols = eda.numericColumns;
  const catCols = eda.categoryDistributions.map((d) => d.column);
  const labelCandidates = useMemo(() => {
    const preferred = columns.filter((c) => !numCols.includes(c) && !c.toLowerCase().includes('link'));
    return preferred.length > 0 ? preferred : columns;
  }, [columns, numCols]);

  const [barCategory, setBarCategory] = useState(catCols[0] || labelCandidates[0] || '');
  const [barMetric, setBarMetric] = useState(numCols[0] || '__count__');
  const [pieCol, setPieCol] = useState(catCols[0] || labelCandidates[0] || '');
  const [countCol, setCountCol] = useState(catCols[0] || labelCandidates[0] || '');
  const [lineCol, setLineCol] = useState(numCols[0] || '');
  const [histCol, setHistCol] = useState(numCols[0] || '');
  const [scatterX, setScatterX] = useState(numCols[0] || '');
  const [scatterY, setScatterY] = useState(numCols[1] || numCols[0] || '');

  const barRef = useRef<HTMLDivElement | null>(null);
  const pieRef = useRef<HTMLDivElement | null>(null);
  const countRef = useRef<HTMLDivElement | null>(null);
  const lineRef = useRef<HTMLDivElement | null>(null);
  const histRef = useRef<HTMLDivElement | null>(null);
  const scatterRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const pairRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setBarCategory(catCols[0] || labelCandidates[0] || '');
    setBarMetric(numCols[0] || '__count__');
    setPieCol(catCols[0] || labelCandidates[0] || '');
    setCountCol(catCols[0] || labelCandidates[0] || '');
    setLineCol(numCols[0] || '');
    setHistCol(numCols[0] || '');
    setScatterX(numCols[0] || '');
    setScatterY(numCols[1] || numCols[0] || '');
  }, [columns.join('|'), numCols.join('|'), catCols.join('|')]);

  const barData = useMemo(() => {
    if (!barCategory) return [];
    const grouped = new Map<string, { sum: number; count: number }>();
    for (const row of records) {
      const key =
        row[barCategory] === null || row[barCategory] === undefined || String(row[barCategory]).trim() === ''
          ? 'Unknown'
          : String(row[barCategory]);
      const entry = grouped.get(key) || { sum: 0, count: 0 };
      entry.count += 1;
      if (barMetric !== '__count__' && typeof row[barMetric] === 'number') {
        entry.sum += row[barMetric] as number;
      }
      grouped.set(key, entry);
    }
    return Array.from(grouped.entries())
      .map(([name, entry]) => ({
        name: shorten(name, 20),
        value: barMetric === '__count__' ? entry.count : Number((entry.sum / entry.count).toFixed(2)),
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 12);
  }, [records, barCategory, barMetric]);

  const pieData = useMemo(() => {
    if (!pieCol) return [];
    const counts = new Map<string, number>();
    for (const row of records) {
      const key =
        row[pieCol] === null || row[pieCol] === undefined || String(row[pieCol]).trim() === ''
          ? 'Missing'
          : String(row[pieCol]);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 6).map(([name, value]) => ({ name: shorten(name, 18), value }));
    const remainder = sorted.slice(6).reduce((acc, [, c]) => acc + c, 0);
    if (remainder > 0) top.push({ name: 'Other', value: remainder });
    return top;
  }, [records, pieCol]);

  const countData = useMemo(() => {
    if (!countCol) return [];
    const counts = new Map<string, number>();
    for (const row of records) {
      const key =
        row[countCol] === null || row[countCol] === undefined || String(row[countCol]).trim() === ''
          ? 'Missing'
          : String(row[countCol]);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([label, count]) => ({ label: shorten(label, 18), count }));
  }, [records, countCol]);

  const lineData = useMemo(() => {
    if (!lineCol) return [];
    return records
      .slice(0, 80)
      .map((row, idx) => {
        const val = row[lineCol];
        if (typeof val !== 'number' || !Number.isFinite(val)) return null;
        return { index: idx + 1, value: val };
      })
      .filter((item): item is { index: number; value: number } => item !== null);
  }, [records, lineCol]);

  const histogramStat = useMemo(
    () => eda.numericStats.find((s) => s.column === histCol) || eda.numericStats[0] || null,
    [eda.numericStats, histCol]
  );

  const scatterData = useMemo(() => {
    if (!scatterX || !scatterY) return [];
    const labelCol = labelCandidates[0];
    return records
      .slice(0, 300)
      .map((row, idx) => {
        const x = row[scatterX];
        const y = row[scatterY];
        if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return null;
        return { x, y, name: labelCol && row[labelCol] ? String(row[labelCol]).slice(0, 36) : `Row ${idx + 1}` };
      })
      .filter((p): p is { x: number; y: number; name: string } => p !== null);
  }, [records, scatterX, scatterY, labelCandidates]);

  const activePairR = useMemo(() => {
    if (!scatterX || !scatterY) return null;
    if (scatterX === scatterY) return 1;
    const match = eda.strongCorrelations.find(
      (p) => (p.colA === scatterX && p.colB === scatterY) || (p.colA === scatterY && p.colB === scatterX)
    );
    return match ? match.r : null;
  }, [eda.strongCorrelations, scatterX, scatterY]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Bar Chart */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">1. Bar Chart</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {barMetric === '__count__' ? `Counts by ${barCategory}` : `Mean ${barMetric} by ${barCategory}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <select
                value={barCategory}
                onChange={(e) => setBarCategory(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-800 max-w-[120px]"
              >
                {labelCandidates.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={barMetric}
                onChange={(e) => setBarMetric(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-800 max-w-[120px]"
              >
                <option value="__count__">Count</option>
                {numCols.map((c) => (
                  <option key={c} value={c}>Avg {c}</option>
                ))}
              </select>
              <PngDownloadButton targetRef={barRef} filename={`bar_${barCategory}`} />
            </div>
          </div>
          <div ref={barRef} className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} margin={{ top: 8, right: 12, left: 0, bottom: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10.5, fill: '#475569' }} angle={-22} textAnchor="end" interval={0} height={54} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} width={46} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6 }} />
                <Bar dataKey="value" fill="#1d4ed8" radius={[3, 3, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 2. Pie Chart */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">2. Pie Chart</h3>
              <p className="text-xs text-slate-500 mt-0.5">Category share breakdown</p>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <select
                value={pieCol}
                onChange={(e) => setPieCol(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-800 max-w-[140px]"
              >
                {labelCandidates.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <PngDownloadButton targetRef={pieRef} filename={`pie_${pieCol}`} />
            </div>
          </div>
          <div ref={pieRef} className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="48%" innerRadius={48} outerRadius={86} paddingAngle={2}>
                  {pieData.map((entry, idx) => (
                    <Cell key={entry.name} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 3. Histogram */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">3. Histogram</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {histogramStat ? `Skewness ${histogramStat.skewness} · ${histogramStat.outlierCount} outlier(s)` : 'Numeric distribution'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              {numCols.length > 0 && (
                <select
                  value={histCol}
                  onChange={(e) => setHistCol(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-800 max-w-[140px]"
                >
                  {numCols.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              )}
              <PngDownloadButton targetRef={histRef} filename={`histogram_${histCol}`} />
            </div>
          </div>
          <div ref={histRef} className="h-72 w-full">
            {histogramStat ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={histogramStat.histogram} margin={{ top: 8, right: 12, left: 0, bottom: 28 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="bin" tick={{ fontSize: 10, fill: '#475569' }} angle={-18} textAnchor="end" interval={0} height={48} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} width={40} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6 }} />
                  <Bar dataKey="count" fill="#334155" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">No numeric columns available.</div>
            )}
          </div>
        </section>

        {/* 4. Count Plot (Horizontal) */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">4. Count Plot</h3>
              <p className="text-xs text-slate-500 mt-0.5">Horizontal frequency ranking (top 10)</p>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <select
                value={countCol}
                onChange={(e) => setCountCol(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-800 max-w-[140px]"
              >
                {labelCandidates.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <PngDownloadButton targetRef={countRef} filename={`count_plot_${countCol}`} />
            </div>
          </div>
          <div ref={countRef} className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={countData} layout="vertical" margin={{ top: 4, right: 18, left: 10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis type="category" dataKey="label" width={110} tick={{ fontSize: 10.5, fill: '#334155' }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6 }} />
                <Bar dataKey="count" fill="#0f766e" radius={[0, 3, 3, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* 5. Line Chart */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">5. Line Chart</h3>
              <p className="text-xs text-slate-500 mt-0.5">Sequential trend (first 80 records)</p>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              {numCols.length > 0 && (
                <select
                  value={lineCol}
                  onChange={(e) => setLineCol(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-800 max-w-[140px]"
                >
                  {numCols.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              )}
              <PngDownloadButton targetRef={lineRef} filename={`line_${lineCol}`} />
            </div>
          </div>
          <div ref={lineRef} className="h-72 w-full">
            {lineData.length > 1 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={lineData} margin={{ top: 8, right: 16, left: 0, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="index" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} width={46} />
                  <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6 }} />
                  <Line type="monotone" dataKey="value" stroke="#0f766e" strokeWidth={2} dot={{ r: 2 }} activeDot={{ r: 4.5 }} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">Requires 2+ numeric values.</div>
            )}
          </div>
        </section>

        {/* 6. Scatter Plot */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">6. Scatter Plot</h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {activePairR !== null ? `Pearson r = ${activePairR > 0 ? '+' : ''}${activePairR.toFixed(3)}` : 'Paired numeric relationship'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {numCols.length >= 2 && (
                <>
                  <select
                    value={scatterX}
                    onChange={(e) => setScatterX(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-800 max-w-[100px]"
                  >
                    {numCols.map((c) => (
                      <option key={c} value={c}>X: {c}</option>
                    ))}
                  </select>
                  <select
                    value={scatterY}
                    onChange={(e) => setScatterY(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-800 max-w-[100px]"
                  >
                    {numCols.map((c) => (
                      <option key={c} value={c}>Y: {c}</option>
                    ))}
                  </select>
                </>
              )}
              <PngDownloadButton targetRef={scatterRef} filename={`scatter_${scatterX}_${scatterY}`} />
            </div>
          </div>
          <div ref={scatterRef} className="h-72 w-full">
            {scatterData.length >= 2 && numCols.length >= 2 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 16, left: 0, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" dataKey="x" name={scatterX} tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis type="number" dataKey="y" name={scatterY} tick={{ fontSize: 11, fill: '#475569' }} width={46} />
                  <ZAxis range={[36, 36]} />
                  <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ fontSize: 12, borderRadius: 6 }} />
                  <Scatter data={scatterData} fill="#1d4ed8" fillOpacity={0.7} />
                </ScatterChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">Requires 2+ numeric columns.</div>
            )}
          </div>
        </section>

        {/* 7. Box Plot */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">7. Box Plot (Outlier Distribution)</h3>
              <p className="text-xs text-slate-500 mt-0.5">IQR boxes, median lines, whiskers, and red outlier points</p>
            </div>
            <PngDownloadButton targetRef={boxRef} filename="box_plots" />
          </div>
          <div ref={boxRef}>
            <BoxPlotChart summaries={eda.outlierSummaries.slice(0, 8)} />
          </div>
        </section>

        {/* 8. Correlation Heatmap */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">8. Correlation Heatmap</h3>
            <p className="text-xs text-slate-500 mt-0.5">Pearson r matrix across varying numeric features</p>
          </div>
          {eda.correlationColumns.length >= 2 ? (
            <div className="overflow-x-auto">
              <table className="border-collapse w-full text-xs">
                <thead>
                  <tr>
                    <th className="p-2" />
                    {eda.correlationColumns.map((col) => (
                      <th key={col} className="p-1.5 text-center font-mono text-[10.5px] font-medium text-slate-700 max-w-[82px] truncate" title={col}>
                        {shorten(col, 10)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {eda.correlationColumns.map((rowCol, i) => (
                    <tr key={rowCol}>
                      <td className="p-1.5 pr-2.5 text-right font-mono text-[10.5px] font-medium text-slate-700 whitespace-nowrap max-w-[100px] truncate" title={rowCol}>
                        {shorten(rowCol, 12)}
                      </td>
                      {eda.correlationColumns.map((col, j) => {
                        const val = eda.correlationMatrix[i][j];
                        const colors = correlationColor(val);
                        return (
                          <td key={`${rowCol}-${col}`} className="p-0.5">
                            <div
                              title={`${rowCol} vs ${col}: r = ${val.toFixed(3)}`}
                              className={`h-10 min-w-[48px] rounded flex items-center justify-center font-mono tabular-nums text-[10.5px] font-medium ${colors.bg} ${colors.text}`}
                            >
                              {val.toFixed(2)}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-4 flex items-center justify-between text-[11px] text-slate-500">
                <span>−1.0 Negative</span>
                <div className="flex-1 mx-3 h-2 rounded-full bg-gradient-to-r from-red-600 via-slate-100 to-blue-700" />
                <span>+1.0 Positive</span>
              </div>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">Requires 2+ varying numeric columns.</div>
          )}
        </section>
      </div>

      {/* 9. Multivariate Pair Plot */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-start justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">9. Multivariate Pair Plot Matrix</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Diagonal cells show individual histograms; off-diagonal cells compare each pair of numeric variables (up to 4 columns).
            </p>
          </div>
          <PngDownloadButton targetRef={pairRef} filename="pair_plot_matrix" />
        </div>
        <div ref={pairRef}>
          <PairPlotChart records={records} columns={eda.correlationColumns.length >= 2 ? eda.correlationColumns : numCols} />
        </div>
      </section>
    </div>
  );
}
