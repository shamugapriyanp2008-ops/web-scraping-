import { useRef } from 'react';
import { ArrowRight, Globe, Loader2, UploadCloud } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type {
  ActiveSection,
  AIInsightsResponse,
  CleaningSummary,
  EDAResult,
  ScrapeResult,
} from '../types';
import { PUBLIC_EXAMPLES, type ScrapeOptions } from './ScraperView';

interface OverviewViewProps {
  urlInput: string;
  onUrlChange: (url: string) => void;
  isScraping: boolean;
  progressStep: string;
  error: string | null;
  scrapeResult: ScrapeResult | null;
  cleaning: CleaningSummary | null;
  eda: EDAResult | null;
  insights: AIInsightsResponse | null;
  onScrape: (override?: Partial<ScrapeOptions>) => void;
  onFileSelected: (file: File) => void;
  onNavigate: (section: ActiveSection) => void;
}

export function OverviewView({
  urlInput,
  onUrlChange,
  isScraping,
  progressStep,
  error,
  scrapeResult,
  cleaning,
  eda,
  insights,
  onScrape,
  onFileSelected,
  onNavigate,
}: OverviewViewProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const primaryHistogram = eda?.numericStats.find((s) => s.histogram.length > 1) || null;
  const primaryCategory = eda?.categoryDistributions[0] || null;
  const totalOutliers = eda ? eda.outlierSummaries.reduce((a, o) => a + o.outlierCount, 0) : 0;

  return (
    <div className="space-y-6">
      {/* Main Entry Card */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 lg:p-7">
        <div className="max-w-3xl">
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
            style={{ textWrap: 'balance' }}
          >
            Smart EDA – Interactive Data Analysis Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-2xl">
            Upload a CSV or Excel dataset—or scrape a live public webpage—to clean data, detect IQR outliers, explore univariate, bivariate, and multivariate patterns, and download PDF, Excel, CSV, and PNG reports.
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.tsv,.xlsx,.xls"
            onChange={(e) => {
              if (e.target.files?.[0]) {
                onFileSelected(e.target.files[0]);
                e.target.value = '';
              }
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap"
          >
            <UploadCloud className="w-4 h-4" />
            Upload CSV / Excel
          </button>
          <button
            type="button"
            onClick={() => onNavigate('scraper')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Globe className="w-4 h-4" />
            Scrape Public Website
          </button>
        </div>

        {/* Inline quick URL bar when no dataset is loaded */}
        {!scrapeResult && (
          <div className="mt-6 pt-5 border-t border-slate-100 space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onScrape({ tableIndex: undefined });
              }}
              className="flex flex-col sm:flex-row gap-2.5 max-w-2xl"
            >
              <input
                type="url"
                value={urlInput}
                onChange={(e) => onUrlChange(e.target.value)}
                placeholder="Or enter a public URL (e.g., https://books.toscrape.com/)"
                aria-label="Website URL to scrape"
                className="flex-1 px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600"
              />
              <button
                type="submit"
                disabled={isScraping || !urlInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                {isScraping ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                {isScraping ? 'Extracting...' : 'Fetch Live Data'}
              </button>
            </form>

            {isScraping && (
              <p className="text-xs text-blue-800 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {progressStep}
              </p>
            )}
            {error && !isScraping && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                {error}
              </div>
            )}

            <div>
              <p className="text-xs font-medium text-slate-500 mb-2.5">
                Quick-load live public datasets (real HTTP scraping):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {PUBLIC_EXAMPLES.map((ex) => (
                  <button
                    key={ex.url}
                    type="button"
                    disabled={isScraping}
                    onClick={() => {
                      onUrlChange(ex.url);
                      onScrape({ url: ex.url, maxPages: ex.pages, mode: 'auto', tableIndex: undefined });
                    }}
                    className="text-left p-3 rounded-lg border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-blue-300 transition-colors"
                  >
                    <div className="text-xs font-semibold text-slate-900">{ex.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{ex.description}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Populated KPI overview */}
      {scrapeResult && cleaning && eda && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs text-slate-500">Dataset Shape</div>
              <div className="text-2xl font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                {eda.rowCount.toLocaleString()} × {eda.columnCount}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {eda.numericColumns.length} num · {eda.categoricalColumns.length} cat
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs text-slate-500">Completeness</div>
              <div className="text-2xl font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                {eda.completenessPct}%
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {eda.missingCells} missing cells
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs text-slate-500">IQR Outliers</div>
              <div className="text-2xl font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                {totalOutliers}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {cleaning.duplicatesRemoved} duplicates removed
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs text-slate-500">Active Source</div>
              <div className="text-base font-semibold text-slate-900 mt-1 truncate" title={scrapeResult.meta.pageTitle}>
                {scrapeResult.meta.pageTitle}
              </div>
              <div className="text-xs text-slate-500 mt-1 truncate">
                {scrapeResult.meta.sourceKind === 'upload' ? 'Uploaded File' : 'Live Web Scrape'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5">
              <div className="flex items-center justify-between gap-4 mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {primaryHistogram
                      ? `Distribution of ${primaryHistogram.column}`
                      : primaryCategory
                        ? `Top Values in ${primaryCategory.column}`
                        : 'Dataset Overview'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {primaryHistogram
                      ? `Mean ${primaryHistogram.mean} · Median ${primaryHistogram.median} · IQR ${primaryHistogram.iqr}`
                      : primaryCategory
                        ? `${primaryCategory.uniqueCount} unique categories`
                        : 'Computed directly from your active dataset'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('charts')}
                  className="text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
                >
                  Open all 9 charts →
                </button>
              </div>
              <div className="h-64 w-full">
                {primaryHistogram ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={primaryHistogram.histogram} margin={{ top: 8, right: 12, left: 0, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="bin" tick={{ fontSize: 10.5, fill: '#475569' }} angle={-18} textAnchor="end" height={46} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} width={40} />
                      <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6 }} />
                      <Bar dataKey="count" fill="#1d4ed8" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : primaryCategory ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={primaryCategory.values.slice(0, 8)} margin={{ top: 8, right: 12, left: 0, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 10.5, fill: '#475569' }} angle={-18} textAnchor="end" height={46} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} width={40} />
                      <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6 }} />
                      <Bar dataKey="count" fill="#1d4ed8" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Explore EDA or Visualizations to inspect your columns.
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">Quick Workflow</h2>
              <div className="divide-y divide-slate-100">
                {[
                  { id: 'upload' as ActiveSection, title: 'Data Understanding', meta: 'Head/Tail 5, types & important columns' },
                  { id: 'cleaning' as ActiveSection, title: 'Data Cleaning', meta: 'Missing values, casing & IQR treatment' },
                  { id: 'eda' as ActiveSection, title: 'EDA & Outliers', meta: 'Univariate, bivariate, box plots & r' },
                  { id: 'charts' as ActiveSection, title: 'Visualizations (9 Charts)', meta: 'Includes count plot, pair plot & PNG' },
                  { id: 'insights' as ActiveSection, title: 'AI Insights', meta: insights ? 'Generated and ready' : 'Optional Gemini narrative analysis' },
                  { id: 'export' as ActiveSection, title: 'Reports & Export', meta: 'PDF, Excel, CSV & stat summary' },
                ].map((step) => (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => onNavigate(step.id)}
                    className="w-full py-2.5 flex items-center justify-between gap-2 text-left group"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 group-hover:text-blue-700">{step.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">{step.meta}</div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-700 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
