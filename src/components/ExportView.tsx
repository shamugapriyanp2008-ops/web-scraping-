import { Download, FileJson, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import {
  buildMarkdownReport,
  downloadAnalysisJson,
  downloadCleanedCsv,
  downloadExcelWorkbook,
  downloadMarkdownReport,
  downloadRawCsv,
} from '../lib/exporter';
import type {
  AIInsightsResponse,
  CleaningSummary,
  DataRecord,
  EDAResult,
  ScrapeMeta,
} from '../types';

interface ExportViewProps {
  meta: ScrapeMeta;
  rawRecords: DataRecord[];
  cleanedRecords: DataRecord[];
  columns: string[];
  cleaning: CleaningSummary;
  eda: EDAResult;
  insights: AIInsightsResponse | null;
}

export function ExportView({
  meta,
  rawRecords,
  cleanedRecords,
  columns,
  cleaning,
  eda,
  insights,
}: ExportViewProps) {
  const reportPreview = buildMarkdownReport(meta, cleaning, eda, insights);

  const exportItems = [
    {
      title: 'Original Scraped Dataset (CSV)',
      desc: `${rawRecords.length} rows × ${columns.length} columns as directly extracted from the webpage.`,
      icon: FileText,
      actionLabel: 'Download Raw CSV',
      onClick: () => downloadRawCsv(rawRecords, columns, meta.pageTitle),
    },
    {
      title: 'Cleaned Dataset (CSV)',
      desc: `${cleanedRecords.length} rows × ${columns.length} columns after deduplication, normalization, and type conversion.`,
      icon: FileText,
      actionLabel: 'Download Cleaned CSV',
      onClick: () => downloadCleanedCsv(cleanedRecords, columns, meta.pageTitle),
    },
    {
      title: 'Processed Excel Workbook (.xlsx)',
      desc: 'Multi-sheet workbook containing Cleaned Data, Raw Data, Numeric Stats, Column Profile, Correlations, and Summary.',
      icon: FileSpreadsheet,
      actionLabel: 'Download Excel',
      onClick: () => downloadExcelWorkbook(rawRecords, cleanedRecords, columns, eda, cleaning, meta),
    },
    {
      title: 'Analysis Results (JSON)',
      desc: 'Complete structured export with source metadata, cleaning logs, EDA metrics, correlations, AI insights, and records.',
      icon: FileJson,
      actionLabel: 'Download JSON',
      onClick: () => downloadAnalysisJson(meta, cleaning, eda, cleanedRecords, insights),
    },
    {
      title: 'Final Analytical Report (Markdown)',
      desc: 'Formatted report summarizing methodology, schema, descriptive statistics, correlations, and AI conclusions.',
      icon: Download,
      actionLabel: 'Download Report (.md)',
      onClick: () => downloadMarkdownReport(meta, cleaning, eda, insights),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Export Datasets &amp; Final Report</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Download raw records, cleaned data, multi-sheet Excel workbooks, JSON results, or the formatted analytical report.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {exportItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900">{item.title}</div>
                    <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={item.onClick}
                  className="no-print inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  {item.actionLabel}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Report preview */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Analytical Report Preview</h3>
        </div>
        <pre className="p-6 text-xs font-mono text-slate-700 whitespace-pre-wrap overflow-x-auto leading-relaxed max-h-[420px] overflow-y-auto bg-slate-50/50">
          {reportPreview}
        </pre>
      </div>

      {/* Companion Python + Streamlit project reference */}
      <div className="no-print bg-white border border-slate-200 rounded-lg p-6">
        <h3 className="text-sm font-semibold text-slate-900">Companion Python &amp; Streamlit Source Code</h3>
        <p className="text-xs text-slate-600 mt-1 max-w-3xl">
          The workspace also includes a complete, modular Python + Streamlit implementation inside <span className="font-mono text-slate-900">python_project/</span> using BeautifulSoup, Requests, Pandas, NumPy, Matplotlib, Seaborn, Plotly, OpenPyXL, and the Google GenAI SDK.
        </p>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="bg-slate-50 border border-slate-200 rounded-md p-4 font-mono text-slate-700 space-y-1">
            <div>python_project/</div>
            <div className="pl-4">├── app.py</div>
            <div className="pl-4">├── requirements.txt</div>
            <div className="pl-4">├── README.md</div>
            <div className="pl-4">└── modules/</div>
            <div className="pl-8">├── scraper.py</div>
            <div className="pl-8">├── cleaner.py</div>
            <div className="pl-8">├── eda.py</div>
            <div className="pl-8">├── visualizer.py</div>
            <div className="pl-8">├── ai_insights.py</div>
            <div className="pl-8">└── exporter.py</div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-md p-4 font-mono text-slate-700 space-y-2">
            <div className="font-sans text-xs font-medium text-slate-500">Run locally with Streamlit</div>
            <div>cd python_project</div>
            <div>pip install -r requirements.txt</div>
            <div>streamlit run app.py</div>
          </div>
        </div>
      </div>
    </div>
  );
}
