import { useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  Lightbulb,
  Menu,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { cleanDataset, DEFAULT_CLEANING_OPTIONS } from './lib/cleaner';
import { buildInsightsPayload, performEDA } from './lib/eda';
import type {
  ActiveSection,
  AIInsightsResponse,
  CleaningOptions,
  ScrapeResult,
} from './types';
import { OverviewView } from './components/OverviewView';
import { ScraperView, type ScrapeOptions } from './components/ScraperView';
import { CleaningView } from './components/CleaningView';
import { EDAView } from './components/EDAView';
import { ChartsView } from './components/ChartsView';
import { InsightsView } from './components/InsightsView';
import { ExportView } from './components/ExportView';

const NAV_ITEMS: Array<{
  id: ActiveSection;
  label: string;
  icon: typeof LayoutDashboard;
  requiresData?: boolean;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'scraper', label: 'Web Scraper', icon: Globe },
  { id: 'cleaning', label: 'Data Cleaning', icon: SlidersHorizontal, requiresData: true },
  { id: 'eda', label: 'EDA Statistics', icon: FileSpreadsheet, requiresData: true },
  { id: 'charts', label: 'Visualizations', icon: BarChart3, requiresData: true },
  { id: 'insights', label: 'AI Insights', icon: Lightbulb, requiresData: true },
  { id: 'export', label: 'Export & Report', icon: Download, requiresData: true },
];

const SECTION_LABELS: Record<ActiveSection, string> = {
  overview: 'Overview',
  scraper: 'Web Scraper',
  cleaning: 'Data Cleaning',
  eda: 'EDA Statistics',
  charts: 'Visualizations',
  insights: 'AI Insights',
  export: 'Export & Report',
};

function EmptyDataState({
  title,
  onGoToScraper,
}: {
  title: string;
  onGoToScraper: () => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-12 text-center max-w-xl mx-auto mt-8">
      <Globe className="w-8 h-8 text-slate-400 mx-auto mb-3" />
      <h2 className="text-base font-semibold text-slate-900">{title} requires scraped data</h2>
      <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
        Start by extracting live records from a publicly accessible webpage in the Web Scraper tab. All cleaning logs, statistics, charts, and exports are computed dynamically from real data.
      </p>
      <button
        type="button"
        onClick={onGoToScraper}
        className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
      >
        Open Web Scraper
      </button>
    </div>
  );
}

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Scraper state
  const [urlInput, setUrlInput] = useState('https://books.toscrape.com/');
  const [maxPages, setMaxPages] = useState(2);
  const [mode, setMode] = useState<ScrapeOptions['mode']>('auto');
  const [isScraping, setIsScraping] = useState(false);
  const [progressStep, setProgressStep] = useState('');
  const [scrapeError, setScrapeError] = useState<string | null>(null);
  const [scrapeResult, setScrapeResult] = useState<ScrapeResult | null>(null);

  // Cleaning state
  const [cleaningOptions, setCleaningOptions] = useState<CleaningOptions>(DEFAULT_CLEANING_OPTIONS);

  // AI Insights state
  const [insights, setInsights] = useState<AIInsightsResponse | null>(null);
  const [isGeneratingInsights, setIsGeneratingInsights] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  const cleaningOutput = useMemo(() => {
    if (!scrapeResult) return null;
    return cleanDataset(scrapeResult.records, scrapeResult.meta.columns, cleaningOptions);
  }, [scrapeResult, cleaningOptions]);

  const edaOutput = useMemo(() => {
    if (!scrapeResult || !cleaningOutput) return null;
    return performEDA(cleaningOutput.cleanedRecords, scrapeResult.meta.columns);
  }, [scrapeResult, cleaningOutput]);

  async function handleScrape(override?: Partial<ScrapeOptions>) {
    const targetUrl = (override?.url ?? urlInput).trim();
    const targetPages = override?.maxPages ?? maxPages;
    const targetMode = override?.mode ?? mode;
    const targetTableIndex = override?.tableIndex;

    if (!targetUrl) return;
    setIsScraping(true);
    setScrapeError(null);
    setInsights(null);
    setInsightsError(null);
    setProgressStep('Validating URL and checking robots.txt rules...');

    const progressTimer = setTimeout(() => {
      setProgressStep('Fetching HTML content and parsing structured records...');
    }, 900);

    try {
      const response = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: targetUrl,
          maxPages: targetPages,
          mode: targetMode,
          tableIndex: targetTableIndex,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to scrape the target website.');
      }
      setScrapeResult(data as ScrapeResult);
      if (activeSection === 'overview') {
        setActiveSection('scraper');
      }
    } catch (err) {
      setScrapeError(err instanceof Error ? err.message : 'Unable to reach the scraping service.');
    } finally {
      clearTimeout(progressTimer);
      setIsScraping(false);
      setProgressStep('');
    }
  }

  async function handleGenerateInsights() {
    if (!scrapeResult || !cleaningOutput || !edaOutput) return;
    setIsGeneratingInsights(true);
    setInsightsError(null);

    try {
      const payload = buildInsightsPayload(
        scrapeResult.meta,
        cleaningOutput.summary,
        edaOutput,
        cleaningOutput.cleanedRecords
      );
      const response = await fetch('/api/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Unable to generate AI insights.');
      }
      setInsights(data.insights as AIInsightsResponse);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'Failed to generate AI insights.');
    } finally {
      setIsGeneratingInsights(false);
    }
  }

  function navigate(section: ActiveSection) {
    setActiveSection(section);
    setMobileMenuOpen(false);
  }

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => navigate('overview')}
          className="font-display text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap"
        >
          Scrape &amp; EDA Lab
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1 text-slate-500 hover:text-slate-900"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Dashboard sections">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          const locked = Boolean(item.requiresData && !scrapeResult);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-50 text-blue-800'
                  : locked
                    ? 'text-slate-400 hover:text-slate-600 hover:bg-slate-50'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
            </button>
          );
        })}
      </nav>

      {scrapeResult && cleaningOutput && (
        <div className="p-4 border-t border-slate-200 text-xs space-y-1">
          <div className="font-medium text-slate-800 truncate" title={scrapeResult.meta.pageTitle}>
            {scrapeResult.meta.pageTitle}
          </div>
          <div className="text-slate-500 tabular-nums">
            {cleaningOutput.cleanedRecords.length} rows · {scrapeResult.meta.columns.length} cols
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full border-r border-slate-200 z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 hover:text-slate-900"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">Analytics</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate whitespace-nowrap">
                {SECTION_LABELS[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {scrapeResult ? (
              <button
                type="button"
                onClick={() => navigate('export')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Export Report
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('scraper')}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                New Scrape
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {activeSection === 'overview' && (
            <OverviewView
              urlInput={urlInput}
              onUrlChange={setUrlInput}
              isScraping={isScraping}
              progressStep={progressStep}
              error={scrapeError}
              scrapeResult={scrapeResult}
              cleaning={cleaningOutput?.summary ?? null}
              eda={edaOutput}
              insights={insights}
              onScrape={handleScrape}
              onNavigate={navigate}
            />
          )}

          {activeSection === 'scraper' && (
            <ScraperView
              urlInput={urlInput}
              onUrlChange={setUrlInput}
              maxPages={maxPages}
              onMaxPagesChange={setMaxPages}
              mode={mode}
              onModeChange={setMode}
              isScraping={isScraping}
              progressStep={progressStep}
              error={scrapeError}
              scrapeResult={scrapeResult}
              onScrape={handleScrape}
              onGoToCleaning={() => navigate('cleaning')}
            />
          )}

          {activeSection === 'cleaning' &&
            (scrapeResult && cleaningOutput ? (
              <CleaningView
                options={cleaningOptions}
                onOptionsChange={setCleaningOptions}
                summary={cleaningOutput.summary}
                rawRecords={scrapeResult.records}
                cleanedRecords={cleaningOutput.cleanedRecords}
                columns={scrapeResult.meta.columns}
                onGoToEDA={() => navigate('eda')}
              />
            ) : (
              <EmptyDataState title="Data Cleaning" onGoToScraper={() => navigate('scraper')} />
            ))}

          {activeSection === 'eda' &&
            (scrapeResult && cleaningOutput && edaOutput ? (
              <EDAView
                eda={edaOutput}
                duplicatesRemoved={cleaningOutput.summary.duplicatesRemoved}
                onGoToCharts={() => navigate('charts')}
              />
            ) : (
              <EmptyDataState title="EDA Statistics" onGoToScraper={() => navigate('scraper')} />
            ))}

          {activeSection === 'charts' &&
            (scrapeResult && cleaningOutput && edaOutput ? (
              <ChartsView
                records={cleaningOutput.cleanedRecords}
                columns={scrapeResult.meta.columns}
                eda={edaOutput}
              />
            ) : (
              <EmptyDataState title="Visualizations" onGoToScraper={() => navigate('scraper')} />
            ))}

          {activeSection === 'insights' &&
            (scrapeResult && cleaningOutput && edaOutput ? (
              <InsightsView
                insights={insights}
                isLoading={isGeneratingInsights}
                error={insightsError}
                onGenerate={handleGenerateInsights}
                sourceTitle={scrapeResult.meta.pageTitle}
              />
            ) : (
              <EmptyDataState title="AI Insights" onGoToScraper={() => navigate('scraper')} />
            ))}

          {activeSection === 'export' &&
            (scrapeResult && cleaningOutput && edaOutput ? (
              <ExportView
                meta={scrapeResult.meta}
                rawRecords={scrapeResult.records}
                cleanedRecords={cleaningOutput.cleanedRecords}
                columns={scrapeResult.meta.columns}
                cleaning={cleaningOutput.summary}
                eda={edaOutput}
                insights={insights}
              />
            ) : (
              <EmptyDataState title="Export & Report" onGoToScraper={() => navigate('scraper')} />
            ))}
        </main>
      </div>
    </div>
  );
}
