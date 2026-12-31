import { ArrowRight, Globe, Loader2, ShieldCheck } from 'lucide-react';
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
  onNavigate,
}: OverviewViewProps) {
  const workflowStages = [
    { label: 'Website URL', done: Boolean(scrapeResult || urlInput.trim()) },
    { label: 'Web Scraping', done: Boolean(scrapeResult) },
    { label: 'Raw Dataset', done: Boolean(scrapeResult) },
    { label: 'Data Cleaning', done: Boolean(cleaning) },
    { label: 'EDA', done: Boolean(eda) },
    { label: 'Visualizations', done: Boolean(eda) },
    { label: 'AI Insights', done: Boolean(insights) },
    { label: 'Final Report', done: Boolean(eda) },
  ];

  // Quick overview chart: first numeric histogram or first category distribution
  const primaryHistogram = eda?.numericStats.find((s) => s.histogram.length > 1) || null;
  const primaryCategory = eda?.categoryDistributions[0] || null;

  return (
    <div className="space-y-6">
      {/* Hero / URL Launcher */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 lg:p-7">
        <div className="max-w-3xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900" style={{ textWrap: 'balance' }}>
            Web Scraping and Exploratory Data Analysis Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-2xl">
            Extract structured data from any publicly accessible webpage, clean and preprocess records automatically, explore distributions and correlations with interactive charts, and generate plain-English analytical reports.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onScrape({ tableIndex: undefined });
          }}
          className="mt-5 flex flex-col sm:flex-row gap-3 max-w-3xl"
        >
          <div className="relative flex-1">
            <Globe className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="url"
              required
              value={urlInput}
              onChange={(e) => onUrlChange(e.target.value)}
              placeholder="Enter a public URL (e.g., https://books.toscrape.com/)"
              aria-label="Website URL to scrape"
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={isScraping || !urlInput.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            {isScraping ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Scraping...
              </>
            ) : (
              'Scrape & Analyze'
            )}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Checks robots.txt and rate limits
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-slate-300">·</span>
          <span>Live HTML extraction — no mock or hardcoded data</span>
        </div>

        {isScraping && (
          <div className="mt-5 pt-4 border-t border-slate-100 text-xs text-blue-800 flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{progressStep}</span>
          </div>
        )}

        {error && !isScraping && (
          <div className="mt-5 p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
            {error}
          </div>
        )}

        {/* Quick live example URLs */}
        {!scrapeResult && !isScraping && (
          <div className="mt-6 pt-5 border-t border-slate-100">
            <p className="text-xs font-medium text-slate-500 mb-3">
              Try a live scrape on a publicly accessible website:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {PUBLIC_EXAMPLES.map((ex) => (
                <button
                  key={ex.url}
                  type="button"
                  onClick={() => {
                    onUrlChange(ex.url);
                    onScrape({ url: ex.url, maxPages: ex.pages, mode: 'auto', tableIndex: undefined });
                  }}
                  className="text-left p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-blue-300 transition-colors"
                >
                  <div className="text-xs font-semibold text-slate-900">{ex.label}</div>
                  <div className="text-[11px] text-slate-500 mt-1 leading-relaxed">{ex.description}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Workflow progress strip */}
      <section className="bg-white border border-slate-200 rounded-lg px-5 py-4 overflow-x-auto">
        <div className="flex items-center justify-between gap-2 min-w-[680px]">
          {workflowStages.map((stage, idx) => (
            <div key={stage.label} className="flex items-center gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`w-5 h-5 rounded-full text-[11px] font-mono flex items-center justify-center shrink-0 ${
                    stage.done
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {idx + 1}
                </span>
                <span className={`text-xs whitespace-nowrap ${stage.done ? 'font-medium text-slate-900' : 'text-slate-500'}`}>
                  {stage.label}
                </span>
              </div>
              {idx < workflowStages.length - 1 && (
                <ArrowRight className="w-3.5 h-3.5 text-slate-300 shrink-0 ml-1" />
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Populated summary metrics & snapshot */}
      {scrapeResult && cleaning && eda && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs text-slate-500">Cleaned Records</div>
              <div className="text-2xl font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                {eda.rowCount.toLocaleString()}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                From {cleaning.rawRows} raw · {cleaning.duplicatesRemoved} duplicates removed
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs text-slate-500">Dataset Dimensions</div>
              <div className="text-2xl font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                {eda.columnCount} cols
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {eda.numericColumns.length} numeric · {eda.categoricalColumns.length} categorical
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs text-slate-500">Completeness</div>
              <div className="text-2xl font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                {eda.completenessPct}%
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {eda.missingCells} missing of {eda.totalCells} cells
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <div className="text-xs text-slate-500">Source Extraction</div>
              <div className="text-base font-semibold text-slate-900 mt-1 truncate">
                {scrapeResult.meta.strategy.charAt(0).toUpperCase() + scrapeResult.meta.strategy.slice(1)}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {scrapeResult.meta.pagesFetched} page(s) · {scrapeResult.meta.fetchDurationMs} ms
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
                        : 'Dataset Preview'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {primaryHistogram
                      ? `Mean ${primaryHistogram.mean} · Median ${primaryHistogram.median} · Range ${primaryHistogram.min} to ${primaryHistogram.max}`
                      : primaryCategory
                        ? `${primaryCategory.uniqueCount} unique values across ${eda.rowCount} records`
                        : 'Generated directly from extracted records'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('charts')}
                  className="text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
                >
                  Open all 6 charts →
                </button>
              </div>

              <div className="h-64 w-full">
                {primaryHistogram ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={primaryHistogram.histogram} margin={{ top: 8, right: 12, left: 0, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="bin" tick={{ fontSize: 11, fill: '#475569' }} angle={-18} textAnchor="end" height={46} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} width={40} />
                      <Tooltip
                        formatter={(val: unknown) => [Number(val).toLocaleString(), 'Records']}
                        contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#e2e8f0' }}
                      />
                      <Bar dataKey="count" fill="#1d4ed8" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : primaryCategory ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={primaryCategory.values.slice(0, 8)} margin={{ top: 8, right: 12, left: 0, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} angle={-18} textAnchor="end" height={46} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} width={40} />
                      <Tooltip contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#e2e8f0' }} />
                      <Bar dataKey="count" fill="#1d4ed8" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    Open EDA or Charts to inspect column distributions.
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 mb-1">Next Analytical Steps</h2>
                <p className="text-xs text-slate-500 mb-4 truncate" title={scrapeResult.meta.pageTitle}>
                  Source: {scrapeResult.meta.pageTitle}
                </p>

                <div className="divide-y divide-slate-100">
                  {[
                    {
                      section: 'cleaning' as ActiveSection,
                      title: 'Review cleaning rules',
                      meta: `${cleaning.duplicatesRemoved} duplicates removed`,
                    },
                    {
                      section: 'eda' as ActiveSection,
                      title: 'Inspect descriptive statistics',
                      meta: `${eda.numericStats.length} numeric profiles`,
                    },
                    {
                      section: 'charts' as ActiveSection,
                      title: 'Explore 6 interactive charts',
                      meta: 'Bar, pie, line, histogram, scatter, heatmap',
                    },
                    {
                      section: 'insights' as ActiveSection,
                      title: 'Generate AI insights',
                      meta: insights ? 'Summary ready' : 'Plain-English Gemini analysis',
                    },
                    {
                      section: 'export' as ActiveSection,
                      title: 'Export CSV, Excel & report',
                      meta: 'Includes Python Streamlit modules',
                    },
                  ].map((item) => (
                    <button
                      key={item.section}
                      type="button"
                      onClick={() => onNavigate(item.section)}
                      className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:text-blue-700 transition-colors group"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900 group-hover:text-blue-700">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{item.meta}</div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-700 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
