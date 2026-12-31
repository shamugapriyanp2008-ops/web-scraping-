import { useEffect, useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { computeCrossTab, computeGroupSummary } from '../lib/eda';
import type { DataRecord, EDAResult } from '../types';
import { BoxPlotChart } from './BoxPlotChart';

interface EDAViewProps {
  records: DataRecord[];
  columns: string[];
  eda: EDAResult;
  duplicatesRemoved: number;
  onGoToCharts: () => void;
}

type EDATab = 'overview' | 'univariate' | 'bivariate' | 'outliers';

export function EDAView({ records, columns, eda, duplicatesRemoved, onGoToCharts }: EDAViewProps) {
  const [tab, setTab] = useState<EDATab>('overview');

  // Univariate selection
  const [uniCol, setUniCol] = useState<string>(eda.numericColumns[0] || columns[0] || '');
  // Bivariate selections
  const [biColA, setBiColA] = useState<string>(eda.numericColumns[0] || eda.categoricalColumns[0] || columns[0] || '');
  const [biColB, setBiColB] = useState<string>(
    eda.numericColumns[1] || eda.categoricalColumns[0] || eda.numericColumns[0] || columns[1] || columns[0] || ''
  );

  useEffect(() => {
    setUniCol(eda.numericColumns[0] || columns[0] || '');
    setBiColA(eda.categoricalColumns[0] || eda.numericColumns[0] || columns[0] || '');
    setBiColB(eda.numericColumns[0] || eda.categoricalColumns[1] || columns[1] || columns[0] || '');
  }, [columns.join('|')]);

  const uniProfile = useMemo(
    () => eda.columnProfiles.find((p) => p.name === uniCol) || eda.columnProfiles[0],
    [eda.columnProfiles, uniCol]
  );
  const uniNumericStat = useMemo(
    () => eda.numericStats.find((s) => s.column === uniCol) || null,
    [eda.numericStats, uniCol]
  );
  const uniCatDist = useMemo(() => {
    const existing = eda.categoryDistributions.find((d) => d.column === uniCol);
    if (existing) return existing;
    const freq = new Map<string, number>();
    let nonNull = 0;
    for (const r of records) {
      const v = r[uniCol];
      if (v === null || v === undefined || String(v).trim() === '') continue;
      nonNull += 1;
      const k = String(v);
      freq.set(k, (freq.get(k) || 0) + 1);
    }
    return {
      column: uniCol,
      uniqueCount: freq.size,
      values: Array.from(freq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([label, count]) => ({
          label,
          count,
          pct: nonNull > 0 ? Math.round((count / nonNull) * 1000) / 10 : 0,
        })),
    };
  }, [eda.categoryDistributions, records, uniCol]);

  const isNumA = eda.numericColumns.includes(biColA);
  const isNumB = eda.numericColumns.includes(biColB);

  const biScatterData = useMemo(() => {
    if (!isNumA || !isNumB) return [];
    return records
      .map((r, idx) => {
        const x = r[biColA];
        const y = r[biColB];
        if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return null;
        return { x, y, name: `Row ${idx + 1}` };
      })
      .filter((p): p is { x: number; y: number; name: string } => p !== null);
  }, [records, biColA, biColB, isNumA, isNumB]);

  const biCorrPair = useMemo(
    () =>
      eda.strongCorrelations.find(
        (c) => (c.colA === biColA && c.colB === biColB) || (c.colA === biColB && c.colB === biColA)
      ) || null,
    [eda.strongCorrelations, biColA, biColB]
  );

  const biGroupSummary = useMemo(() => {
    if (isNumA === isNumB) return [];
    const catCol = isNumA ? biColB : biColA;
    const numCol = isNumA ? biColA : biColB;
    return computeGroupSummary(records, catCol, numCol);
  }, [records, biColA, biColB, isNumA, isNumB]);

  const biCrossTab = useMemo(() => {
    if (isNumA || isNumB || !biColA || !biColB) return null;
    return computeCrossTab(records, biColA, biColB);
  }, [records, biColA, biColB, isNumA, isNumB]);

  const totalOutliers = useMemo(
    () => eda.outlierSummaries.reduce((acc, o) => acc + o.outlierCount, 0),
    [eda.outlierSummaries]
  );

  return (
    <div className="space-y-6">
      {/* Sub-navigation tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              { id: 'overview', label: 'Overview & Summary' },
              { id: 'univariate', label: 'Univariate Analysis' },
              { id: 'bivariate', label: 'Bivariate Analysis' },
              { id: 'outliers', label: `Outliers & Correlations (${totalOutliers})` },
            ] as Array<{ id: EDATab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === item.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onGoToCharts}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
        >
          All 9 Visualizations
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Rows</div>
              <div className="text-2xl font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                {eda.rowCount.toLocaleString()}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">{duplicatesRemoved} duplicates removed</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Columns</div>
              <div className="text-2xl font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                {eda.columnCount}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {eda.numericColumns.length} num · {eda.categoricalColumns.length} cat
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Completeness</div>
              <div className="text-2xl font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                {eda.completenessPct}%
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {eda.totalCells - eda.missingCells} / {eda.totalCells} cells
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Missing Values</div>
              <div className="text-2xl font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                {eda.missingCells}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">{eda.missingPct}% of cells</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4 col-span-2 lg:col-span-1">
              <div className="text-xs text-slate-500">IQR Outliers</div>
              <div className="text-2xl font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                {totalOutliers}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                Across {eda.outlierSummaries.length} numeric col(s)
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">Column Schema &amp; Missing Value Profile</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Column</th>
                    <th className="py-2.5 px-4 font-semibold">Type</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Non-Null</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Missing</th>
                    <th className="py-2.5 px-4 font-semibold min-w-[150px]">Completeness</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Unique</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {eda.columnProfiles.map((col) => {
                    const fillPct = Math.max(0, Math.min(100, 100 - col.missingPct));
                    return (
                      <tr key={col.name} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">{col.name}</td>
                        <td className="py-2.5 px-4 text-slate-600 capitalize whitespace-nowrap">{col.inferredType}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">{col.nonNullCount}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {col.missingCount} ({col.missingPct}%)
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  fillPct >= 90 ? 'bg-blue-600' : fillPct >= 60 ? 'bg-amber-500' : 'bg-red-500'
                                }`}
                                style={{ width: `${fillPct}%` }}
                              />
                            </div>
                            <span className="font-mono tabular-nums text-[11px] text-slate-500 w-9 text-right">
                              {fillPct.toFixed(0)}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">{col.uniqueCount}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {eda.numericStats.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">Descriptive Statistics (Numerical Columns)</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Column</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Count</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Mean</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Median</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Mode</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Std Dev</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Min</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Q1</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Q3</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Max</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Skew</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Outliers</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {eda.numericStats.map((s) => (
                      <tr key={s.column} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">{s.column}</td>
                        <td className="py-2.5 px-3 text-right text-slate-700">{s.count}</td>
                        <td className="py-2.5 px-3 text-right text-slate-900">{s.mean.toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right text-slate-900">{s.median.toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right text-slate-600">{s.mode !== null ? s.mode.toLocaleString() : '—'}</td>
                        <td className="py-2.5 px-3 text-right text-slate-700">{s.std.toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right text-slate-700">{s.min.toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right text-slate-600">{s.q1.toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right text-slate-600">{s.q3.toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right text-slate-900">{s.max.toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right text-slate-600">{s.skewness}</td>
                        <td className="py-2.5 px-4 text-right">
                          {s.outlierCount > 0 ? (
                            <span className="text-red-700 font-semibold">{s.outlierCount}</span>
                          ) : (
                            <span className="text-slate-500">0</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* UNIVARIATE TAB */}
      {tab === 'univariate' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Univariate Analysis (Single Column)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Inspect central tendency, spread, missing rate, and frequency distribution for any column.
              </p>
            </div>
            <select
              value={uniCol}
              onChange={(e) => setUniCol(e.target.value)}
              aria-label="Select column for univariate analysis"
              className="bg-slate-50 border border-slate-300 rounded-md px-3 py-1.5 text-xs font-mono text-slate-900 min-w-[200px]"
            >
              {columns.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {uniNumericStat ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {[
                  { label: 'Mean', val: uniNumericStat.mean },
                  { label: 'Median', val: uniNumericStat.median },
                  { label: 'Mode', val: uniNumericStat.mode ?? '—' },
                  { label: 'Min', val: uniNumericStat.min },
                  { label: 'Max', val: uniNumericStat.max },
                  { label: 'Std Dev', val: uniNumericStat.std },
                ].map((stat) => (
                  <div key={stat.label} className="bg-white border border-slate-200 rounded-lg p-4">
                    <div className="text-xs text-slate-500">{stat.label}</div>
                    <div className="text-lg font-semibold text-slate-900 font-mono tabular-nums mt-1">
                      {typeof stat.val === 'number' ? stat.val.toLocaleString() : stat.val}
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <h3 className="text-sm font-semibold text-slate-900 mb-1">Frequency Distribution — {uniCol}</h3>
                <p className="text-xs text-slate-500 mb-4 tabular-nums">
                  IQR: {uniNumericStat.iqr} · Skewness: {uniNumericStat.skewness} · Missing: {uniNumericStat.missingCount} · Outliers: {uniNumericStat.outlierCount}
                </p>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={uniNumericStat.histogram} margin={{ top: 8, right: 12, left: 0, bottom: 28 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="bin" tick={{ fontSize: 10.5, fill: '#475569' }} angle={-18} textAnchor="end" height={48} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} width={42} />
                      <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#e2e8f0' }} />
                      <Bar dataKey="count" fill="#1d4ed8" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <h3 className="text-sm font-semibold text-slate-900 mb-1">Value Counts — {uniCol}</h3>
                <p className="text-xs text-slate-500 mb-4 tabular-nums">
                  Type: {uniProfile?.inferredType} · Unique: {uniCatDist.uniqueCount} · Missing: {uniProfile?.missingCount ?? 0}
                </p>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={uniCatDist.values.slice(0, 10)} margin={{ top: 8, right: 12, left: 0, bottom: 32 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 10.5, fill: '#475569' }} angle={-22} textAnchor="end" height={58} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} width={42} />
                      <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#e2e8f0' }} />
                      <Bar dataKey="count" fill="#334155" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">Frequency Table</h3>
                </div>
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-4 text-left font-semibold">Value</th>
                      <th className="py-2 px-4 text-right font-semibold">Count</th>
                      <th className="py-2 px-4 text-right font-semibold">Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {uniCatDist.values.map((v) => (
                      <tr key={v.label}>
                        <td className="py-2 px-4 text-slate-800 max-w-[200px] truncate">{v.label}</td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-700">{v.count}</td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-500">{v.pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* BIVARIATE TAB */}
      {tab === 'bivariate' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Bivariate Analysis (Two Variables)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Compare numeric vs. numeric (scatter &amp; correlation), categorical vs. numeric (grouped means), or categorical vs. categorical (cross-tabulation).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={biColA}
                onChange={(e) => setBiColA(e.target.value)}
                aria-label="First column"
                className="bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1.5 font-mono text-slate-900"
              >
                {columns.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <span className="text-slate-400">vs</span>
              <select
                value={biColB}
                onChange={(e) => setBiColB(e.target.value)}
                aria-label="Second column"
                className="bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1.5 font-mono text-slate-900"
              >
                {columns.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          {isNumA && isNumB ? (
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Numeric Relationship: {biColA} vs {biColB}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {biCorrPair
                    ? `Pearson r = ${biCorrPair.r > 0 ? '+' : ''}${biCorrPair.r.toFixed(3)} (${biCorrPair.r >= 0 ? 'positive' : 'negative'} linear relationship)`
                    : 'Scatter distribution across paired observations'}
                </p>
              </div>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 10, right: 16, left: 0, bottom: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" dataKey="x" name={biColA} tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis type="number" dataKey="y" name={biColB} tick={{ fontSize: 11, fill: '#475569' }} width={48} />
                    <ZAxis range={[36, 36]} />
                    <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={{ fontSize: 12, borderRadius: 6 }} />
                    <Scatter data={biScatterData} fill="#1d4ed8" fillOpacity={0.7} />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : isNumA !== isNumB ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">
                  Mean {isNumA ? biColA : biColB} by {isNumA ? biColB : biColA}
                </h3>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={biGroupSummary} margin={{ top: 8, right: 12, left: 0, bottom: 32 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="category" tick={{ fontSize: 10.5, fill: '#475569' }} angle={-20} textAnchor="end" height={56} />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} width={48} />
                      <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6 }} />
                      <Bar dataKey="mean" fill="#0f766e" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">Group Comparison Table</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2 px-4 text-left font-semibold">Group</th>
                        <th className="py-2 px-3 text-right font-semibold">Count</th>
                        <th className="py-2 px-3 text-right font-semibold">Mean</th>
                        <th className="py-2 px-3 text-right font-semibold">Median</th>
                        <th className="py-2 px-3 text-right font-semibold">Min</th>
                        <th className="py-2 px-4 text-right font-semibold">Max</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {biGroupSummary.map((g) => (
                        <tr key={g.category}>
                          <td className="py-2 px-4 font-sans text-slate-800 max-w-[160px] truncate">{g.category}</td>
                          <td className="py-2 px-3 text-right text-slate-700">{g.count}</td>
                          <td className="py-2 px-3 text-right font-semibold text-slate-900">{g.mean}</td>
                          <td className="py-2 px-3 text-right text-slate-700">{g.median}</td>
                          <td className="py-2 px-3 text-right text-slate-600">{g.min}</td>
                          <td className="py-2 px-4 text-right text-slate-600">{g.max}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : biCrossTab ? (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">
                  Cross-Tabulation: {biColA} × {biColB}
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4 text-left font-semibold">{biColA} \ {biColB}</th>
                      {biCrossTab.cols.map((ck) => (
                        <th key={ck} className="py-2.5 px-3 text-right font-semibold max-w-[110px] truncate">{ck}</th>
                      ))}
                      <th className="py-2.5 px-4 text-right font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {biCrossTab.rows.map((rk) => (
                      <tr key={rk}>
                        <td className="py-2.5 px-4 font-sans font-medium text-slate-900 max-w-[160px] truncate">{rk}</td>
                        {biCrossTab.cols.map((ck) => (
                          <td key={`${rk}-${ck}`} className="py-2.5 px-3 text-right text-slate-700">
                            {biCrossTab.matrix[rk]?.[ck] || 0}
                          </td>
                        ))}
                        <td className="py-2.5 px-4 text-right font-semibold text-slate-900">
                          {biCrossTab.rowTotals[rk]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* OUTLIERS & CORRELATIONS TAB */}
      {tab === 'outliers' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-900">IQR Outlier Detection &amp; Box Plots</h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              Values below <span className="font-mono">Q1 − 1.5 × IQR</span> or above <span className="font-mono">Q3 + 1.5 × IQR</span> are flagged as red points. Adjust outlier treatment anytime in Data Cleaning.
            </p>
            <BoxPlotChart summaries={eda.outlierSummaries} />
          </div>

          {eda.outlierSummaries.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">IQR Fence Summary Table</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4 text-left font-semibold">Column</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Q1</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Median</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Q3</th>
                      <th className="py-2.5 px-3 text-right font-semibold">IQR</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Lower Fence</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Upper Fence</th>
                      <th className="py-2.5 px-4 text-right font-semibold">Outliers (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {eda.outlierSummaries.map((o) => (
                      <tr key={o.column}>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{o.column}</td>
                        <td className="py-2.5 px-3 text-right text-slate-700">{o.q1}</td>
                        <td className="py-2.5 px-3 text-right text-slate-900">{o.median}</td>
                        <td className="py-2.5 px-3 text-right text-slate-700">{o.q3}</td>
                        <td className="py-2.5 px-3 text-right text-slate-700">{o.iqr}</td>
                        <td className="py-2.5 px-3 text-right text-slate-600">{o.lowerFence}</td>
                        <td className="py-2.5 px-3 text-right text-slate-600">{o.upperFence}</td>
                        <td className="py-2.5 px-4 text-right">
                          <span className={o.outlierCount > 0 ? 'text-red-700 font-semibold' : 'text-slate-500'}>
                            {o.outlierCount} ({o.outlierPct}%)
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="text-sm font-semibold text-slate-900">Pearson Correlation Relationships</h3>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              Sorted strongest to weakest across numeric column pairs.
            </p>
            {eda.strongCorrelations.length === 0 ? (
              <p className="text-xs text-slate-500">
                Requires at least two varying numeric columns to compute correlations.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {eda.strongCorrelations.map((pair) => {
                  const absR = Math.abs(pair.r);
                  const strength =
                    absR >= 0.7 ? 'Strong' : absR >= 0.4 ? 'Moderate' : absR >= 0.2 ? 'Weak' : 'Negligible';
                  const dir = pair.r > 0 ? 'positive' : pair.r < 0 ? 'negative' : 'neutral';
                  const explanation =
                    absR >= 0.7
                      ? `As ${pair.colA} increases, ${pair.colB} moves strongly in the ${pair.r > 0 ? 'same' : 'opposite'} direction.`
                      : absR >= 0.4
                        ? `Shows a moderate ${dir} relationship worth exploring further.`
                        : `Little to no linear association between ${pair.colA} and ${pair.colB}.`;
                  return (
                    <div key={`${pair.colA}-${pair.colB}`} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono font-medium text-slate-900">
                          {pair.colA} <span className="text-slate-400 font-sans mx-1">vs</span> {pair.colB}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">{strength} {dir} — {explanation}</p>
                      </div>
                      <div className={`font-mono font-semibold tabular-nums shrink-0 ${pair.r >= 0.4 ? 'text-blue-700' : pair.r <= -0.4 ? 'text-red-700' : 'text-slate-600'}`}>
                        r = {pair.r > 0 ? `+${pair.r.toFixed(3)}` : pair.r.toFixed(3)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
