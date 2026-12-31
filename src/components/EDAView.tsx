import { ArrowRight } from 'lucide-react';
import type { EDAResult } from '../types';

interface EDAViewProps {
  eda: EDAResult;
  duplicatesRemoved: number;
  onGoToCharts: () => void;
}

export function EDAView({ eda, duplicatesRemoved, onGoToCharts }: EDAViewProps) {
  return (
    <div className="space-y-6">
      {/* Dataset overview KPIs */}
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
          <div className="text-xs text-slate-500">Data Completeness</div>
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
          <div className="text-xs text-slate-500 mt-1 tabular-nums">{eda.missingPct}% of dataset</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-500">Numeric Variables</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 font-mono tabular-nums">
            {eda.numericColumns.length}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {eda.strongCorrelations.length} correlation pair(s)
          </div>
        </div>
      </div>

      {/* Column profile table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Column Schema &amp; Missing Value Profile</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Inferred data type, completeness bar, cardinality, and representative value per column.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToCharts}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            Explore Charts
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Column</th>
                <th className="py-2.5 px-4 font-semibold">Type</th>
                <th className="py-2.5 px-4 font-semibold text-right">Non-Null</th>
                <th className="py-2.5 px-4 font-semibold text-right">Missing</th>
                <th className="py-2.5 px-4 font-semibold min-w-[160px]">Completeness</th>
                <th className="py-2.5 px-4 font-semibold text-right">Unique</th>
                <th className="py-2.5 px-4 font-semibold">Sample Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {eda.columnProfiles.map((col) => {
                const fillPct = Math.max(0, Math.min(100, 100 - col.missingPct));
                return (
                  <tr key={col.name} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">
                      {col.name}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 capitalize whitespace-nowrap">
                      {col.inferredType}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {col.nonNullCount}
                    </td>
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
                        <span className="font-mono tabular-nums text-[11px] text-slate-500 w-10 text-right">
                          {fillPct.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {col.uniqueCount}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 max-w-[240px] truncate">
                      {col.sampleValue || '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Descriptive statistics table */}
      {eda.numericStats.length > 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Descriptive Statistics (Numeric Columns)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Central tendency, dispersion, quartiles, skewness, and outlier count using the 1.5 × IQR rule.
            </p>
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
                    <td className="py-2.5 px-4 text-right text-slate-700">
                      {s.outlierCount > 0 ? (
                        <span className="text-amber-700 font-semibold">{s.outlierCount}</span>
                      ) : (
                        '0'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg p-6 text-sm text-slate-600">
          No numeric columns were detected in this dataset. Try scraping a catalog, news feed, or data table to view descriptive statistics.
        </div>
      )}

      {/* Correlations + Categorical breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">Strongest Numeric Correlations</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Pearson correlation coefficient (<span className="font-mono">r</span>) ranges from −1.0 (negative) to +1.0 (positive).
          </p>
          {eda.strongCorrelations.length === 0 ? (
            <p className="text-xs text-slate-500">
              At least two varying numeric columns are required to compute correlation pairs.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {eda.strongCorrelations.slice(0, 8).map((pair) => {
                const absR = Math.abs(pair.r);
                const strength =
                  absR >= 0.7 ? 'Strong' : absR >= 0.4 ? 'Moderate' : absR >= 0.2 ? 'Weak' : 'Negligible';
                const direction = pair.r > 0 ? 'positive' : pair.r < 0 ? 'negative' : 'none';
                return (
                  <div key={`${pair.colA}-${pair.colB}`} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                    <div className="min-w-0">
                      <span className="font-mono text-slate-900">{pair.colA}</span>
                      <span className="text-slate-400 mx-1.5">vs</span>
                      <span className="font-mono text-slate-900">{pair.colB}</span>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {strength} {direction !== 'none' ? `${direction} association` : 'association'}
                      </div>
                    </div>
                    <div className="text-right shrink-0 w-24">
                      <div className={`font-mono font-semibold tabular-nums ${pair.r >= 0.4 ? 'text-blue-700' : pair.r <= -0.4 ? 'text-red-700' : 'text-slate-700'}`}>
                        {pair.r > 0 ? `+${pair.r.toFixed(3)}` : pair.r.toFixed(3)}
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                        <div
                          className={`h-full rounded-full ${pair.r >= 0 ? 'bg-blue-600' : 'bg-red-500'}`}
                          style={{ width: `${Math.min(100, absR * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">Top Categorical Frequencies</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Most common values observed across categorical columns.
          </p>
          {eda.categoryDistributions.length === 0 ? (
            <p className="text-xs text-slate-500">
              No repeating categorical columns were identified in this dataset.
            </p>
          ) : (
            <div className="space-y-5">
              {eda.categoryDistributions.slice(0, 3).map((dist) => (
                <div key={dist.column}>
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-mono font-semibold text-slate-800">{dist.column}</span>
                    <span className="text-slate-500 tabular-nums">{dist.uniqueCount} unique</span>
                  </div>
                  <div className="space-y-1.5">
                    {dist.values.slice(0, 5).map((item) => (
                      <div key={item.label} className="flex items-center gap-3 text-xs">
                        <span className="w-32 truncate text-slate-700" title={item.label}>
                          {item.label}
                        </span>
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-slate-800 rounded-full" style={{ width: `${item.pct}%` }} />
                        </div>
                        <span className="font-mono tabular-nums text-slate-600 w-16 text-right shrink-0">
                          {item.count} ({item.pct}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
