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
  UploadCloud,
  X,
} from 'lucide-react';
import { cleanDataset, DEFAULT_CLEANING_OPTIONS } from './lib/cleaner';
import { buildInsightsPayload, performEDA } from './lib/eda';
import { parseUploadedDataset } from './lib/fileLoader';
import type {
  ActiveSection,
  AIInsightsResponse,
  CleaningOptions,
  ScrapeResult,
} from './types';
import { OverviewView } from './components/OverviewView';
import { UploadView } from './components/UploadView';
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
  { id: 'upload', label: 'Upload Dataset', icon: UploadCloud },
  { id: 'scraper', label: 'Web Scraper', icon: Globe },
  { id: 'cleaning', label: 'Data Cleaning', icon: SlidersHorizontal, requiresData: true },
  { id: 'eda', label: 'EDA & Outliers', icon: FileSpreadsheet, requiresData: true },
  { id: 'charts', label: 'Visualizations', icon: BarChart3, requiresData: true },
  { id: 'insights', label: 'AI Insights', icon: Lightbulb, requiresData: true },
  { id: 'export', label: 'Reports & Export', icon: Download, requiresData: true },
];

const SECTION_LABELS: Record<ActiveSection, string> = {
  overview: 'Overview',
  upload: 'Upload Dataset',
  scraper: 'Web Scraper',
  cleaning: 'Data Cleaning',
  eda: 'EDA & Outliers',
  charts: 'Visualizations',
  insights: 'AI Insights',
  export: 'Reports & Export',
};

function EmptyDataState({
  title,
  onUpload,
  onScrape,
}: {
  title: string;
  onUpload: () => void;
  onScrape: () => void;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-12 text-center max-w-xl mx-auto mt-8">
      <UploadCloud className="w-8 h-8 text-slate-400 mx-auto mb-3" />
      <h2 className="text-base font-semibold text-slate-900">{title} requires an active dataset</h2>
      <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
        Upload a CSV or Excel file, or scrape a publicly accessible webpage. Every calculation, outlier check, chart, and report is generated dynamically from your real dataset.
      </p>
      <div className="mt-5 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={onUpload}
          className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
        >
          Upload CSV / Excel
        </button>
        <button
          type="button"
          onClick={onScrape}
          className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
        >
          Open Web Scraper
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Dataset upload state
  const [uploadedFileRef, setUploadedFileRef] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Scraper state
  const [urlInput, setUrlInput] = useState('https://books.toscrape.com/');
  const [maxPages, setMaxPages] = useState(2);
  const [mode, setMode] = useState<ScrapeOptions['mode']>('auto');
  const [isScraping, setIsScraping] = useState(false);
  const [progressStep, setProgressStep] = useState('');
  const [scrapeError, setScrapeError] = useState<string | null>(null);

  // Active dataset (from either CSV/Excel upload or live web scrape)
  const [dataset, setDataset] = useState<ScrapeResult | null>(null);

  // Cleaning state
  const [cleaningOptions, setCleaningOptions] = useState<CleaningOptions>(DEFAULT_CLEANING_OPTIONS);

  // AI Insights state
  const [insights, setInsights] = useState<AIInsightsResponse | null>(null);
  const [isGeneratingInsights, setIsGeneratingInsights] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  const cleaningOutput = useMemo(() => {
    if (!dataset) return null;
    return cleanDataset(dataset.records, dataset.meta.columns, cleaningOptions);
  }, [dataset, cleaningOptions]);

  const edaOutput = useMemo(() => {
    if (!dataset || !cleaningOutput) return null;
    return performEDA(cleaningOutput.cleanedRecords, dataset.meta.columns);
  }, [dataset, cleaningOutput]);

  async function handleFileSelected(file: File, sheetName?: string) {
    setIsUploading(true);
    setUploadError(null);
    setInsights(null);
    setInsightsError(null);
    try {
      const parsed = await parseUploadedDataset(file, sheetName);
      setUploadedFileRef(file);
      setDataset(parsed);
      setActiveSection('upload');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to parse the uploaded file.');
      setActiveSection('upload');
    } finally {
      setIsUploading(false);
    }
  }

  async function handleSheetChange(sheetName: string) {
    if (!uploadedFileRef) return;
    await handleFileSelected(uploadedFileRef, sheetName);
  }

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
      setProgressStep('Fetching HTML content and extracting structured records...');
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
      setUploadedFileRef(null);
      setDataset({
        ...(data as ScrapeResult),
        meta: { ...(data as ScrapeResult).meta, sourceKind: 'scrape' },
      });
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
    if (!dataset || !cleaningOutput || !edaOutput) return;
    setIsGeneratingInsights(true);
    setInsightsError(null);

    try {
      const payload = buildInsightsPayload(
        dataset.meta,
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
          Smart EDA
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
          const locked = Boolean(item.requiresData && !dataset);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`w-full flex items-center px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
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

      {dataset && cleaningOutput && (
        <div className="p-4 border-t border-slate-200 text-xs space-y-1">
          <div className="font-medium text-slate-800 truncate" title={dataset.meta.pageTitle}>
            {dataset.meta.pageTitle}
          </div>
          <div className="text-slate-500 tabular-nums">
            {cleaningOutput.cleanedRecords.length} rows · {dataset.meta.columns.length} cols
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <aside className="hidden lg:block w-60 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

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

      <div className="flex-1 min-w-0 flex flex-col">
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
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">Smart EDA</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate whitespace-nowrap">
                {SECTION_LABELS[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {dataset ? (
              <button
                type="button"
                onClick={() => navigate('export')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Export PDF
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('upload')}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                Upload Dataset
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {activeSection === 'overview' && (
            <OverviewView
              urlInput={urlInput}
              onUrlChange={setUrlInput}
              isScraping={isScraping}
              progressStep={progressStep}
              error={scrapeError}
              scrapeResult={dataset}
              cleaning={cleaningOutput?.summary ?? null}
              eda={edaOutput}
              insights={insights}
              onScrape={handleScrape}
              onFileSelected={(file) => handleFileSelected(file)}
              onNavigate={navigate}
            />
          )}

          {activeSection === 'upload' && (
            <UploadView
              dataset={dataset}
              eda={edaOutput}
              isLoading={isUploading}
              error={uploadError}
              onFileSelected={handleFileSelected}
              onSheetChange={handleSheetChange}
              onGoToCleaning={() => navigate('cleaning')}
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
              scrapeResult={dataset?.meta.sourceKind === 'scrape' ? dataset : null}
              onScrape={handleScrape}
              onGoToCleaning={() => navigate('cleaning')}
            />
          )}

          {activeSection === 'cleaning' &&
            (dataset && cleaningOutput ? (
              <CleaningView
                options={cleaningOptions}
                onOptionsChange={setCleaningOptions}
                summary={cleaningOutput.summary}
                rawRecords={dataset.records}
                cleanedRecords={cleaningOutput.cleanedRecords}
                columns={dataset.meta.columns}
                onGoToEDA={() => navigate('eda')}
              />
            ) : (
              <EmptyDataState
                title="Data Cleaning"
                onUpload={() => navigate('upload')}
                onScrape={() => navigate('scraper')}
              />
            ))}

          {activeSection === 'eda' &&
            (dataset && cleaningOutput && edaOutput ? (
              <EDAView
                records={cleaningOutput.cleanedRecords}
                columns={dataset.meta.columns}
                eda={edaOutput}
                duplicatesRemoved={cleaningOutput.summary.duplicatesRemoved}
                onGoToCharts={() => navigate('charts')}
              />
            ) : (
              <EmptyDataState
                title="EDA & Outliers"
                onUpload={() => navigate('upload')}
                onScrape={() => navigate('scraper')}
              />
            ))}

          {activeSection === 'charts' &&
            (dataset && cleaningOutput && edaOutput ? (
              <ChartsView
                records={cleaningOutput.cleanedRecords}
                columns={dataset.meta.columns}
                eda={edaOutput}
              />
            ) : (
              <EmptyDataState
                title="Visualizations"
                onUpload={() => navigate('upload')}
                onScrape={() => navigate('scraper')}
              />
            ))}

          {activeSection === 'insights' &&
            (dataset && cleaningOutput && edaOutput ? (
              <InsightsView
                insights={insights}
                isLoading={isGeneratingInsights}
                error={insightsError}
                onGenerate={handleGenerateInsights}
                sourceTitle={dataset.meta.pageTitle}
              />
            ) : (
              <EmptyDataState
                title="AI Insights"
                onUpload={() => navigate('upload')}
                onScrape={() => navigate('scraper')}
              />
            ))}

          {activeSection === 'export' &&
            (dataset && cleaningOutput && edaOutput ? (
              <ExportView
                meta={dataset.meta}
                rawRecords={dataset.records}
                cleanedRecords={cleaningOutput.cleanedRecords}
                columns={dataset.meta.columns}
                cleaning={cleaningOutput.summary}
                eda={edaOutput}
                insights={insights}
              />
            ) : (
              <EmptyDataState
                title="Reports & Export"
                onUpload={() => navigate('upload')}
                onScrape={() => navigate('scraper')}
              />
            ))}
        </main>
      </div>
    </div>
  );
}
