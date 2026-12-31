import { AlertCircle, ArrowRight, CheckCircle2, Globe, Loader2, ShieldCheck } from 'lucide-react';
import type { ScrapeResult } from '../types';
import { DataTable } from './DataTable';

export interface ScrapeOptions {
  url: string;
  maxPages: number;
  mode: 'auto' | 'table' | 'catalog' | 'headings';
  tableIndex?: number;
}

interface ScraperViewProps {
  urlInput: string;
  onUrlChange: (url: string) => void;
  maxPages: number;
  onMaxPagesChange: (n: number) => void;
  mode: 'auto' | 'table' | 'catalog' | 'headings';
  onModeChange: (m: 'auto' | 'table' | 'catalog' | 'headings') => void;
  isScraping: boolean;
  progressStep: string;
  error: string | null;
  scrapeResult: ScrapeResult | null;
  onScrape: (override?: Partial<ScrapeOptions>) => void;
  onGoToCleaning: () => void;
}

export const PUBLIC_EXAMPLES = [
  {
    label: 'Books to Scrape',
    url: 'https://books.toscrape.com/',
    description: 'Book catalog with prices, ratings, availability, and links',
    pages: 2,
  },
  {
    label: 'Quotes to Scrape',
    url: 'https://quotes.toscrape.com/',
    description: 'Attributed quotes with authors, tags, and text lengths',
    pages: 2,
  },
  {
    label: 'Hacker News',
    url: 'https://news.ycombinator.com/',
    description: 'Live tech news rankings, points, comments, and domains',
    pages: 1,
  },
  {
    label: 'Wikipedia GDP Table',
    url: 'https://en.wikipedia.org/wiki/List_of_countries_by_GDP_(nominal)',
    description: 'Structured economic table ready for statistical EDA',
    pages: 1,
  },
];

export function ScraperView({
  urlInput,
  onUrlChange,
  maxPages,
  onMaxPagesChange,
  mode,
  onModeChange,
  isScraping,
  progressStep,
  error,
  scrapeResult,
  onScrape,
  onGoToCleaning,
}: ScraperViewProps) {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Collect Live Website Data</h2>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Enter any publicly accessible HTML webpage URL. The scraper checks <span className="font-mono text-xs text-slate-700">robots.txt</span>, respects polite crawl limits, and extracts structured tables, product catalogs, feeds, or article headings.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 shrink-0">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Respects robots.txt &amp; rate limits</span>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onScrape({ tableIndex: undefined });
          }}
          className="space-y-4"
        >
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Globe className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="url"
                required
                value={urlInput}
                onChange={(e) => onUrlChange(e.target.value)}
                placeholder="https://books.toscrape.com/"
                aria-label="Target website URL"
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition-colors"
              />
            </div>
            <button
              type="submit"
              disabled={isScraping || !urlInput.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              {isScraping ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Scraping...
                </>
              ) : (
                'Extract Data'
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1 text-xs text-slate-600">
            <label className="flex items-center gap-2">
              <span className="font-medium text-slate-700">Extraction mode</span>
              <select
                value={mode}
                onChange={(e) => onModeChange(e.target.value as ScrapeOptions['mode'])}
                className="bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              >
                <option value="auto">Auto-detect structure</option>
                <option value="table">HTML tables</option>
                <option value="catalog">Products &amp; catalogs</option>
                <option value="headings">Headings &amp; excerpts</option>
              </select>
            </label>

            <label className="flex items-center gap-2">
              <span className="font-medium text-slate-700">Pages to fetch</span>
              <select
                value={maxPages}
                onChange={(e) => onMaxPagesChange(Number(e.target.value))}
                className="bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              >
                <option value={1}>1 page</option>
                <option value={2}>Up to 2 pages</option>
                <option value={3}>Up to 3 pages</option>
              </select>
            </label>
          </div>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100">
          <p className="text-xs font-medium text-slate-500 mb-3">Quick-test public websites (live scraping)</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {PUBLIC_EXAMPLES.map((ex) => (
              <button
                key={ex.url}
                type="button"
                disabled={isScraping}
                onClick={() => {
                  onUrlChange(ex.url);
                  onMaxPagesChange(ex.pages);
                  onModeChange('auto');
                  onScrape({ url: ex.url, maxPages: ex.pages, mode: 'auto', tableIndex: undefined });
                }}
                className="text-left p-3 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-blue-300 transition-colors disabled:opacity-50"
              >
                <div className="text-xs font-semibold text-slate-900">{ex.label}</div>
                <div className="text-[11px] text-slate-500 mt-1 line-clamp-2">{ex.description}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {isScraping && (
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center gap-3">
            <Loader2 className="w-5 h-5 text-blue-700 animate-spin shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900">Extracting live webpage data</div>
              <div className="text-xs text-slate-500 mt-0.5">{progressStep}</div>
            </div>
          </div>
          <div className="mt-4 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full w-2/3 bg-blue-600 rounded-full animate-pulse" />
          </div>
        </div>
      )}

      {error && !isScraping && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-red-900">Unable to scrape this URL</div>
            <p className="text-xs text-red-800 mt-1">{error}</p>
          </div>
        </div>
      )}

      {scrapeResult && !isScraping && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 text-xs text-emerald-700 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Extraction complete</span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="text-slate-500 font-normal">HTTP {scrapeResult.meta.httpStatus}</span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="text-slate-500 font-normal tabular-nums">{scrapeResult.meta.fetchDurationMs} ms</span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 truncate">{scrapeResult.meta.pageTitle}</h3>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span>{scrapeResult.meta.strategyLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{scrapeResult.meta.totalRecords} raw records</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{scrapeResult.meta.columns.length} columns</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{scrapeResult.meta.pagesFetched} page(s)</span>
                </div>
                <p className="text-xs text-slate-500 pt-0.5">{scrapeResult.meta.robotsSummary}</p>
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

            {scrapeResult.meta.availableTables && scrapeResult.meta.availableTables.length > 1 && (
              <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium text-slate-700 mr-1">Multiple tables found:</span>
                {scrapeResult.meta.availableTables.slice(0, 6).map((t) => {
                  const active = scrapeResult.meta.selectedTableIndex === t.index;
                  return (
                    <button
                      key={t.index}
                      type="button"
                      onClick={() => onScrape({ mode: 'table', tableIndex: t.index })}
                      className={`px-2.5 py-1 rounded-md border text-xs transition-colors whitespace-nowrap max-w-[220px] truncate ${
                        active
                          ? 'bg-blue-50 border-blue-300 text-blue-800 font-medium'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                      }`}
                    >
                      {t.label} ({t.rows}r × {t.cols}c)
                    </button>
                  );
                })}
              </div>
            )}

            {scrapeResult.meta.notes.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-100 space-y-1">
                {scrapeResult.meta.notes.map((note, idx) => (
                  <p key={idx} className="text-xs text-amber-800">
                    Note: {note}
                  </p>
                ))}
              </div>
            )}
          </div>

          <DataTable
            records={scrapeResult.records}
            columns={scrapeResult.meta.columns}
            title="Raw Extracted Dataset Preview"
            subtitle={`${scrapeResult.records.length} rows × ${scrapeResult.meta.columns.length} columns before preprocessing`}
          />
        </div>
      )}
    </div>
  );
}
