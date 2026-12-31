import { useRef, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, FileSpreadsheet, Loader2, UploadCloud } from 'lucide-react';
import type { EDAResult, ScrapeResult } from '../types';
import { DataTable } from './DataTable';

interface UploadViewProps {
  dataset: ScrapeResult | null;
  eda: EDAResult | null;
  isLoading: boolean;
  error: string | null;
  onFileSelected: (file: File, sheetName?: string) => void;
  onSheetChange: (sheetName: string) => void;
  onGoToCleaning: () => void;
}

function formatBytes(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadView({
  dataset,
  eda,
  isLoading,
  error,
  onFileSelected,
  onSheetChange,
  onGoToCleaning,
}: UploadViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewSlice, setPreviewSlice] = useState<'head' | 'tail' | 'all'>('head');

  const isUpload = dataset?.meta.sourceKind === 'upload';

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onFileSelected(files[0]);
  };

  const previewRows = (() => {
    if (!dataset) return [];
    if (previewSlice === 'head') return dataset.records.slice(0, 5);
    if (previewSlice === 'tail') return dataset.records.slice(-5);
    return dataset.records;
  })();

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-slate-900">Upload Dataset (CSV or Excel)</h2>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Drop any CSV, TSV, or Excel (<span className="font-mono text-xs">.xlsx</span>, <span className="font-mono text-xs">.xls</span>) file to inspect its structure, data types, missing values, unique counts, and important features instantly.
          </p>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
            isDragging
              ? 'border-blue-600 bg-blue-50/50'
              : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.tsv,.xlsx,.xls"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
            aria-label="Upload CSV or Excel dataset"
          />
          {isLoading ? (
            <div className="flex flex-col items-center gap-2">
              <Loader2 className="w-7 h-7 text-blue-700 animate-spin" />
              <div className="text-sm font-medium text-slate-900">Parsing dataset...</div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <UploadCloud className="w-8 h-8 text-slate-500" />
              <div className="text-sm font-semibold text-slate-900">
                Drag and drop your file here
              </div>
              <p className="text-xs text-slate-500">
                Supports CSV, TSV, XLSX, and XLS up to 15 MB · Parsed locally in your browser
              </p>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="mt-3 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
              >
                Choose File
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-red-900">File upload failed</div>
              <p className="text-xs text-red-800 mt-1">{error}</p>
            </div>
          </div>
        )}
      </div>

      {/* Data Understanding panel */}
      {dataset && eda && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 text-xs text-emerald-700 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{isUpload ? 'Dataset loaded' : 'Live scraped dataset active'}</span>
                  {dataset.meta.fileSizeBytes && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-500 font-normal">{formatBytes(dataset.meta.fileSizeBytes)}</span>
                    </>
                  )}
                </div>
                <h3 className="text-base font-semibold text-slate-900 truncate flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-slate-500 shrink-0" />
                  {dataset.meta.pageTitle}
                </h3>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
                  <span>Shape: {dataset.records.length} rows × {dataset.meta.columns.length} columns</span>
                  <span aria-hidden="true">·</span>
                  <span>{eda.numericColumns.length} numerical</span>
                  <span aria-hidden="true">·</span>
                  <span>{eda.categoricalColumns.length} categorical</span>
                  <span aria-hidden="true">·</span>
                  <span>{eda.textColumns.length} text / URL</span>
                </div>
              </div>

              <button
                type="button"
                onClick={onGoToCleaning}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 self-start lg:self-center"
              >
                Continue to Data Cleaning
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {dataset.meta.availableSheets && dataset.meta.availableSheets.length > 1 && (
              <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium text-slate-700 mr-1">Excel sheets:</span>
                {dataset.meta.availableSheets.map((sheet) => (
                  <button
                    key={sheet}
                    type="button"
                    onClick={() => onSheetChange(sheet)}
                    className={`px-2.5 py-1 rounded-md border text-xs transition-colors whitespace-nowrap ${
                      dataset.meta.sheetName === sheet
                        ? 'bg-blue-50 border-blue-300 text-blue-800 font-medium'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {sheet}
                  </button>
                ))}
              </div>
            )}

            {dataset.meta.notes.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-100 space-y-1">
                {dataset.meta.notes.map((n, i) => (
                  <p key={i} className="text-xs text-amber-800">Note: {n}</p>
                ))}
              </div>
            )}
          </div>

          {/* Important Columns */}
          {eda.importantColumns.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h3 className="text-sm font-semibold text-slate-900">Identified Important Columns</h3>
              <p className="text-xs text-slate-500 mt-0.5 mb-4">
                Columns with high completeness and analytical variance or strong grouping value.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {eda.importantColumns.map((col) => (
                  <div key={col.name} className="border border-slate-200 rounded-md p-3 bg-slate-50/50">
                    <div className="font-mono text-xs font-semibold text-slate-900 truncate" title={col.name}>
                      {col.name}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 leading-snug">{col.reason}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Head (First 5) / Tail (Last 5) / Full Table */}
          <div className="space-y-3">
            <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg">
              {(
                [
                  { id: 'head', label: 'First 5 Rows (Head)' },
                  { id: 'tail', label: 'Last 5 Rows (Tail)' },
                  { id: 'all', label: `Full Preview (${dataset.records.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPreviewSlice(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    previewSlice === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <DataTable
              records={previewRows}
              columns={dataset.meta.columns}
              title={
                previewSlice === 'head'
                  ? 'First 5 Records (Head)'
                  : previewSlice === 'tail'
                    ? 'Last 5 Records (Tail)'
                    : 'Full Dataset Preview'
              }
              subtitle={`${dataset.records.length} total rows × ${dataset.meta.columns.length} columns`}
            />
          </div>

          {/* Column info table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Column Names, Data Types &amp; Unique Counts</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Column Name</th>
                    <th className="py-2.5 px-4 font-semibold">Inferred Type</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Non-Null</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Missing (%)</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Unique Values</th>
                    <th className="py-2.5 px-4 font-semibold">Sample</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {eda.columnProfiles.map((p) => (
                    <tr key={p.name} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">{p.name}</td>
                      <td className="py-2.5 px-4 text-slate-600 capitalize whitespace-nowrap">{p.inferredType}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">{p.nonNullCount}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {p.missingCount} ({p.missingPct}%)
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">{p.uniqueCount}</td>
                      <td className="py-2.5 px-4 text-slate-500 max-w-[260px] truncate">{p.sampleValue || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
