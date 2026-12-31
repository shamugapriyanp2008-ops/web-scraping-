import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import type {
  CleaningOptions,
  CleaningSummary,
  DataRecord,
  MissingStrategy,
  OutlierTreatment,
} from '../types';
import { DataTable } from './DataTable';

interface CleaningViewProps {
  options: CleaningOptions;
  onOptionsChange: (next: CleaningOptions) => void;
  summary: CleaningSummary;
  rawRecords: DataRecord[];
  cleanedRecords: DataRecord[];
  columns: string[];
  onGoToEDA: () => void;
}

export function CleaningView({
  options,
  onOptionsChange,
  summary,
  rawRecords,
  cleanedRecords,
  columns,
  onGoToEDA,
}: CleaningViewProps) {
  const [previewMode, setPreviewMode] = useState<'cleaned' | 'raw'>('cleaned');

  const toggle = (key: keyof Omit<CleaningOptions, 'missingStrategy' | 'outlierTreatment'>) => {
    onOptionsChange({ ...options, [key]: !options[key] });
  };

  return (
    <div className="space-y-6">
      {/* Before-and-after KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Rows (Before → After)</div>
          <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums font-mono">
            {summary.rawRows} <span className="text-slate-400 font-normal">→</span> {summary.cleanedRows}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {summary.rawRows - summary.cleanedRows} row(s) removed
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Duplicates Removed</div>
          <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums font-mono">
            {summary.duplicatesRemoved}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {summary.caseNormalizedCount} casing fix(es)
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Missing Cells (Before → After)</div>
          <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums font-mono">
            {summary.missingBefore} <span className="text-slate-400 font-normal">→</span> {summary.missingAfter}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {summary.missingFilledCount > 0
              ? `${summary.missingFilledCount} imputed`
              : options.missingStrategy === 'drop_rows'
                ? `${summary.rowsDroppedForMissing} rows dropped`
                : 'Kept for review'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">IQR Outliers Treated</div>
          <div className="text-xl font-semibold text-slate-900 mt-1 tabular-nums font-mono">
            {summary.outliersDetectedBefore}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {options.outlierTreatment === 'cap'
              ? `${summary.outliersCappedCount} capped`
              : options.outlierTreatment === 'remove'
                ? `${summary.outlierRowsRemoved} rows removed`
                : 'Detected (kept)'}
          </div>
        </div>
      </div>

      {/* Controls + log */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">Data Cleaning &amp; Preprocessing Rules</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes apply immediately to all statistics, outlier checks, visualizations, and downloads.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {[
              {
                key: 'removeDuplicates' as const,
                title: 'Remove duplicate records',
                desc: 'Drops identical rows detected across all columns.',
              },
              {
                key: 'trimWhitespace' as const,
                title: 'Trim & normalize whitespace',
                desc: 'Strips leading/trailing spaces and collapses repeated spaces.',
              },
              {
                key: 'stripSpecialChars' as const,
                title: 'Remove stray symbols & control characters',
                desc: 'Cleans citation markers like [1], non-breaking spaces, and stray quotes.',
              },
              {
                key: 'normalizeCasing' as const,
                title: 'Standardize inconsistent text casing',
                desc: 'Unifies variations like "electronics", "ELECTRONICS", and "Electronics" in categorical columns.',
              },
              {
                key: 'convertDataTypes' as const,
                title: 'Auto-convert numeric data types',
                desc: 'Detects numeric values stored as text (currencies, commas, percentages, ratings).',
              },
              {
                key: 'removeInvalidRows' as const,
                title: 'Remove invalid or mostly empty rows',
                desc: 'Drops blank records or rows missing more than 75% of fields.',
              },
            ].map((item) => (
              <label key={item.key} className="flex items-start gap-3 py-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={options[item.key]}
                  onChange={() => toggle(item.key)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-500"
                />
                <div>
                  <div className="text-sm font-medium text-slate-900">{item.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
                </div>
              </label>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 space-y-4">
            <div>
              <div className="text-sm font-medium text-slate-900 mb-2">Missing value handling</div>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'keep', label: 'Keep as missing' },
                    { id: 'fill_median_mode', label: 'Fill with median / mode' },
                    { id: 'fill_mean_mode', label: 'Fill with mean / mode' },
                    { id: 'drop_rows', label: 'Drop incomplete rows' },
                  ] as Array<{ id: MissingStrategy; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onOptionsChange({ ...options, missingStrategy: opt.id })}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                      options.missingStrategy === opt.id
                        ? 'bg-blue-700 border-blue-700 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-sm font-medium text-slate-900 mb-2">IQR outlier treatment (optional)</div>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'keep', label: 'Keep outliers' },
                    { id: 'cap', label: 'Cap at IQR fences' },
                    { id: 'remove', label: 'Remove outlier rows' },
                  ] as Array<{ id: OutlierTreatment; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onOptionsChange({ ...options, outlierTreatment: opt.id })}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                      options.outlierTreatment === opt.id
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Before-and-After Cleaning Log</h3>
            <ul className="space-y-2.5">
              {summary.actionsLog.map((entry, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs text-slate-600 leading-relaxed">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{entry}</span>
                </li>
              ))}
            </ul>

            {summary.conversions.length > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-700 mb-2">Converted Columns</div>
                <div className="space-y-1.5">
                  {summary.conversions.map((conv) => (
                    <div key={conv.column} className="flex items-center justify-between text-xs">
                      <span className="font-mono text-slate-800 truncate">{conv.column}</span>
                      <span className="text-slate-500 tabular-nums shrink-0 ml-2">
                        {conv.fromType} → {conv.toType} ({conv.convertedCount})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onGoToEDA}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
          >
            Open EDA &amp; Outliers
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Preview switcher */}
      <div className="space-y-3">
        <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setPreviewMode('cleaned')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              previewMode === 'cleaned' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Cleaned Dataset ({cleanedRecords.length})
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode('raw')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              previewMode === 'raw' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Original Raw ({rawRecords.length})
          </button>
        </div>

        <DataTable
          records={previewMode === 'cleaned' ? cleanedRecords : rawRecords}
          columns={columns}
          title={previewMode === 'cleaned' ? 'Cleaned Dataset Preview' : 'Original Raw Dataset Preview'}
          subtitle={
            previewMode === 'cleaned'
              ? `${cleanedRecords.length} rows × ${columns.length} columns ready for EDA`
              : `${rawRecords.length} rows × ${columns.length} columns before preprocessing`
          }
        />
      </div>
    </div>
  );
}
