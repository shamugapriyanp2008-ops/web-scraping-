import { useEffect, useMemo, useState } from 'react';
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
import type { DataRecord, EDAResult } from '../types';

interface ChartsViewProps {
  records: DataRecord[];
  columns: string[];
  eda: EDAResult;
}

const CHART_PALETTE = [
  '#1d4ed8', // Cobalt blue
  '#0f766e', // Deep teal
  '#d97706', // Amber
  '#334155', // Slate
  '#dc2626', // Crimson
  '#0284c7', // Sky
  '#65a30d', // Olive
  '#4f46e5', // Indigo
  '#b45309', // Ochre
  '#475569', // Muted slate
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

export function ChartsView({ records, columns, eda }: ChartsViewProps) {
  const numCols = eda.numericColumns;
  const catCols = eda.categoryDistributions.map((d) => d.column);
  const labelCandidates = useMemo(() => {
    const preferred = columns.filter((c) => !numCols.includes(c) && !c.toLowerCase().includes('link'));
    return preferred.length > 0 ? preferred : columns;
  }, [columns, numCols]);

  const [barCategory, setBarCategory] = useState<string>(catCols[0] || labelCandidates[0] || '');
  const [barMetric, setBarMetric] = useState<string>(numCols[0] || '__count__');
  const [pieCol, setPieCol] = useState<string>(catCols[0] || labelCandidates[0] || '');
  const [lineCol, setLineCol] = useState<string>(numCols[0] || '');
  const [histCol, setHistCol] = useState<string>(numCols[0] || '');
  const [scatterX, setScatterX] = useState<string>(numCols[0] || '');
  const [scatterY, setScatterY] = useState<string>(numCols[1] || numCols[0] || '');

  // Keep selections synced whenever a new dataset is scraped
  useEffect(() => {
    setBarCategory(catCols[0] || labelCandidates[0] || '');
    setBarMetric(numCols[0] || '__count__');
    setPieCol(catCols[0] || labelCandidates[0] || '');
    setLineCol(numCols[0] || '');
    setHistCol(numCols[0] || '');
    setScatterX(numCols[0] || '');
    setScatterY(numCols[1] || numCols[0] || '');
  }, [columns.join('|'), numCols.join('|'), catCols.join('|')]);

  // 1) Bar Chart Data
  const barData = useMemo(() => {
    if (!barCategory) return [];
    const grouped = new Map<string, { sum: number; count: number }>();
    for (const row of records) {
      const rawKey = row[barCategory];
      const key = rawKey === null || rawKey === undefined || String(rawKey).trim() === '' ? 'Unknown' : String(rawKey);
      const entry = grouped.get(key) || { sum: 0, count: 0 };
      entry.count += 1;
      if (barMetric !== '__count__' && typeof row[barMetric] === 'number') {
        entry.sum += row[barMetric] as number;
      }
      grouped.set(key, entry);
    }
    return Array.from(grouped.entries())
      .map(([name, entry]) => ({
        name: shorten(name, 22),
        fullName: name,
        value:
          barMetric === '__count__'
            ? entry.count
            : entry.count > 0
              ? Number((entry.sum / entry.count).toFixed(2))
              : 0,
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 12);
  }, [records, barCategory, barMetric]);

  // 2) Pie Chart Data
  const pieData = useMemo(() => {
    if (!pieCol) return [];
    const counts = new Map<string, number>();
    for (const row of records) {
      const rawKey = row[pieCol];
      const key = rawKey === null || rawKey === undefined || String(rawKey).trim() === '' ? 'Missing' : String(rawKey);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 6).map(([name, value]) => ({ name: shorten(name, 20), value }));
    const remainder = sorted.slice(6).reduce((acc, [, c]) => acc + c, 0);
    if (remainder > 0) top.push({ name: 'Other', value: remainder });
    return top;
  }, [records, pieCol]);

  // 3) Line Chart Data
  const lineData = useMemo(() => {
    if (!lineCol) return [];
    const labelCol = labelCandidates[0];
    return records
      .slice(0, 60)
      .map((row, idx) => {
        const val = row[lineCol];
        if (typeof val !== 'number' || !Number.isFinite(val)) return null;
        return {
          index: idx + 1,
          label: labelCol && row[labelCol] ? shorten(String(row[labelCol]), 16) : `#${idx + 1}`,
          value: val,
        };
      })
      .filter((item): item is { index: number; label: string; value: number } => item !== null);
  }, [records, lineCol, labelCandidates]);

  // 4) Histogram Data
  const histogramStat = useMemo(
    () => eda.numericStats.find((s) => s.column === histCol) || eda.numericStats[0] || null,
    [eda.numericStats, histCol]
  );

  // 5) Scatter Plot Data
  const scatterData = useMemo(() => {
    if (!scatterX || !scatterY) return [];
    const labelCol = labelCandidates[0];
    return records
      .map((row, idx) => {
        const x = row[scatterX];
        const y = row[scatterY];
        if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
          return null;
        }
        return {
          x,
          y,
          name: labelCol && row[labelCol] ? String(row[labelCol]).slice(0, 40) : `Row ${idx + 1}`,
        };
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
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Bar Chart</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {barMetric === '__count__' ? 'Record count by category' : `Average ${barMetric} by ${barCategory}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <select
                value={barCategory}
                onChange={(e) => setBarCategory(e.target.value)}
                aria-label="Bar chart category column"
                className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-800 max-w-[140px]"
              >
                {labelCandidates.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={barMetric}
                onChange={(e) => setBarMetric(e.target.value)}
                aria-label="Bar chart value metric"
                className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-800 max-w-[140px]"
              >
                <option value="__count__">Count (frequency)</option>
                {numCols.map((c) => (
                  <option key={c} value={c}>
                    Avg {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="h-72 w-full">
            {barData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} margin={{ top: 8, right: 12, left: 0, bottom: 32 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    angle={-25}
                    textAnchor="end"
                    interval={0}
                    height={56}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} width={46} />
                  <Tooltip
                    formatter={(val: unknown) => [Number(val).toLocaleString(), barMetric === '__count__' ? 'Count' : `Avg ${barMetric}`]}
                    contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#e2e8f0' }}
                  />
                  <Bar dataKey="value" fill="#1d4ed8" radius={[3, 3, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No data available for the selected columns.
              </div>
            )}
          </div>
        </section>

        {/* 2. Pie Chart */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Pie Chart</h3>
              <p className="text-xs text-slate-500 mt-0.5">Proportional share of top categories</p>
            </div>
            <select
              value={pieCol}
              onChange={(e) => setPieCol(e.target.value)}
              aria-label="Pie chart category column"
              className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs text-slate-800 max-w-[160px]"
            >
              {labelCandidates.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="h-72 w-full">
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={48}
                    outerRadius={88}
                    paddingAngle={2}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={entry.name} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: unknown) => [Number(val).toLocaleString(), 'Records']}
                    contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#e2e8f0' }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Select a categorical column to display proportions.
              </div>
            )}
          </div>
        </section>

        {/* 3. Line Chart */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Line Chart</h3>
              <p className="text-xs text-slate-500 mt-0.5">Sequential trend across extracted records (first 60)</p>
            </div>
            {numCols.length > 0 && (
              <select
                value={lineCol}
                onChange={(e) => setLineCol(e.target.value)}
                aria-label="Line chart numeric column"
                className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs text-slate-800 max-w-[160px]"
              >
                {numCols.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="h-72 w-full">
            {lineData.length > 1 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={lineData} margin={{ top: 8, right: 16, left: 0, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="index" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} width={46} />
                  <Tooltip
                    labelFormatter={(idx) => `Record #${idx}`}
                    formatter={(val: unknown) => [Number(val).toLocaleString(), lineCol]}
                    contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#e2e8f0' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke="#0f766e"
                    strokeWidth={2}
                    dot={{ r: 2.5, fill: '#0f766e' }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Requires at least 2 numeric data points.
              </div>
            )}
          </div>
        </section>

        {/* 4. Histogram */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Histogram (Distribution)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {histogramStat
                  ? `Frequency bins · Skewness ${histogramStat.skewness} · ${histogramStat.outlierCount} IQR outlier(s)`
                  : 'Value distribution across intervals'}
              </p>
            </div>
            {numCols.length > 0 && (
              <select
                value={histCol}
                onChange={(e) => setHistCol(e.target.value)}
                aria-label="Histogram numeric column"
                className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs text-slate-800 max-w-[160px]"
              >
                {numCols.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="h-72 w-full">
            {histogramStat && histogramStat.histogram.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={histogramStat.histogram} margin={{ top: 8, right: 12, left: 0, bottom: 28 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="bin"
                    tick={{ fontSize: 10, fill: '#475569' }}
                    angle={-20}
                    textAnchor="end"
                    interval={0}
                    height={48}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} width={40} />
                  <Tooltip
                    formatter={(val: unknown) => [Number(val).toLocaleString(), 'Frequency']}
                    contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#e2e8f0' }}
                  />
                  <Bar dataKey="count" fill="#334155" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No numeric column available for histogram binning.
              </div>
            )}
          </div>
        </section>

        {/* 5. Scatter Plot */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Scatter Plot</h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Relationship between numeric variables
                {activePairR !== null && ` · Pearson r = ${activePairR > 0 ? '+' : ''}${activePairR.toFixed(3)}`}
              </p>
            </div>
            {numCols.length >= 2 && (
              <div className="flex flex-wrap gap-2 text-xs">
                <select
                  value={scatterX}
                  onChange={(e) => setScatterX(e.target.value)}
                  aria-label="Scatter plot X axis"
                  className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-800 max-w-[120px]"
                >
                  {numCols.map((c) => (
                    <option key={c} value={c}>
                      X: {c}
                    </option>
                  ))}
                </select>
                <select
                  value={scatterY}
                  onChange={(e) => setScatterY(e.target.value)}
                  aria-label="Scatter plot Y axis"
                  className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-800 max-w-[120px]"
                >
                  {numCols.map((c) => (
                    <option key={c} value={c}>
                      Y: {c}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="h-72 w-full">
            {scatterData.length >= 2 && numCols.length >= 2 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 16, left: 0, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis type="number" dataKey="x" name={scatterX} tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis type="number" dataKey="y" name={scatterY} tick={{ fontSize: 11, fill: '#475569' }} width={46} />
                  <ZAxis range={[36, 36]} />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    content={({ payload }) => {
                      if (!payload || !payload.length) return null;
                      const pt = payload[0].payload as { x: number; y: number; name: string };
                      return (
                        <div className="bg-white border border-slate-200 rounded-md px-3 py-2 shadow-sm text-xs">
                          <div className="font-semibold text-slate-900 mb-1 max-w-[200px] truncate">{pt.name}</div>
                          <div className="text-slate-600 font-mono tabular-nums">
                            {scatterX}: {pt.x.toLocaleString()}
                          </div>
                          <div className="text-slate-600 font-mono tabular-nums">
                            {scatterY}: {pt.y.toLocaleString()}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Scatter data={scatterData} fill="#1d4ed8" fillOpacity={0.72} />
                </ScatterChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Requires at least 2 numeric columns with valid paired rows.
              </div>
            )}
          </div>
        </section>

        {/* 6. Correlation Heatmap */}
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Correlation Heatmap</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pairwise Pearson correlation coefficients across varying numeric columns.
            </p>
          </div>
          {eda.correlationColumns.length >= 2 ? (
            <div className="overflow-x-auto">
              <table className="border-collapse w-full text-xs">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-slate-400 font-normal" />
                    {eda.correlationColumns.map((col) => (
                      <th
                        key={col}
                        className="p-2 text-center font-mono text-[11px] font-medium text-slate-700 max-w-[90px] truncate"
                        title={col}
                      >
                        {shorten(col, 11)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {eda.correlationColumns.map((rowCol, i) => (
                    <tr key={rowCol}>
                      <td
                        className="p-2 pr-3 text-right font-mono text-[11px] font-medium text-slate-700 whitespace-nowrap max-w-[110px] truncate"
                        title={rowCol}
                      >
                        {shorten(rowCol, 13)}
                      </td>
                      {eda.correlationColumns.map((col, j) => {
                        const val = eda.correlationMatrix[i][j];
                        const colors = correlationColor(val);
                        return (
                          <td key={`${rowCol}-${col}`} className="p-0.5">
                            <div
                              title={`${rowCol} vs ${col}: r = ${val.toFixed(3)}`}
                              className={`h-11 min-w-[54px] rounded flex items-center justify-center font-mono tabular-nums text-[11px] font-medium ${colors.bg} ${colors.text}`}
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
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              At least 2 varying numeric columns are required to draw a correlation heatmap.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
