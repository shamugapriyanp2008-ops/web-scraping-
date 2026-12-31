import * as XLSX from 'xlsx';
import type {
  AIInsightsResponse,
  CleaningSummary,
  DataRecord,
  EDAResult,
  ScrapeMeta,
} from '../types';

function slugifyFilename(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  return cleaned || 'scraped_dataset';
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function recordsToCsv(records: DataRecord[], columns: string[]): string {
  const headerLine = columns.map(escapeCsvCell).join(',');
  const lines = records.map((row) => columns.map((col) => escapeCsvCell(row[col])).join(','));
  return [headerLine, ...lines].join('\r\n');
}

export function downloadRawCsv(records: DataRecord[], columns: string[], title: string) {
  const csv = recordsToCsv(records, columns);
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `${slugifyFilename(title)}_raw.csv`);
}

export function downloadCleanedCsv(records: DataRecord[], columns: string[], title: string) {
  const csv = recordsToCsv(records, columns);
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `${slugifyFilename(title)}_cleaned.csv`);
}

export function downloadExcelWorkbook(
  rawRecords: DataRecord[],
  cleanedRecords: DataRecord[],
  columns: string[],
  eda: EDAResult,
  cleaning: CleaningSummary,
  meta: ScrapeMeta
) {
  const wb = XLSX.utils.book_new();

  const cleanedSheet = XLSX.utils.json_to_sheet(cleanedRecords, { header: columns });
  XLSX.utils.book_append_sheet(wb, cleanedSheet, 'Cleaned_Data');

  const rawSheet = XLSX.utils.json_to_sheet(rawRecords, { header: columns });
  XLSX.utils.book_append_sheet(wb, rawSheet, 'Raw_Data');

  if (eda.numericStats.length > 0) {
    const statsRows = eda.numericStats.map((s) => ({
      Column: s.column,
      Count: s.count,
      Missing: s.missingCount,
      Mean: s.mean,
      Median: s.median,
      Mode: s.mode ?? 'N/A',
      StdDev: s.std,
      Min: s.min,
      Q1: s.q1,
      Q3: s.q3,
      IQR: s.iqr,
      Max: s.max,
      Range: s.range,
      Skewness: s.skewness,
      Outliers_IQR: s.outlierCount,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(statsRows), 'Numeric_Stats');
  }

  const profileRows = eda.columnProfiles.map((p) => ({
    Column: p.name,
    Inferred_Type: p.inferredType,
    Non_Null: p.nonNullCount,
    Missing: p.missingCount,
    Missing_Pct: p.missingPct,
    Unique_Values: p.uniqueCount,
    Sample: p.sampleValue,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(profileRows), 'Column_Profile');

  if (eda.correlationColumns.length >= 2) {
    const corrRows = eda.correlationColumns.map((rowCol, i) => {
      const obj: Record<string, string | number> = { Variable: rowCol };
      eda.correlationColumns.forEach((col, j) => {
        obj[col] = eda.correlationMatrix[i][j];
      });
      return obj;
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(corrRows), 'Correlations');
  }

  const summaryRows = [
    { Metric: 'Source URL', Value: meta.url },
    { Metric: 'Page Title', Value: meta.pageTitle },
    { Metric: 'Extraction Strategy', Value: meta.strategyLabel },
    { Metric: 'Pages Fetched', Value: meta.pagesFetched },
    { Metric: 'Raw Rows', Value: cleaning.rawRows },
    { Metric: 'Cleaned Rows', Value: cleaning.cleanedRows },
    { Metric: 'Duplicates Removed', Value: cleaning.duplicatesRemoved },
    { Metric: 'Invalid Rows Removed', Value: cleaning.invalidRowsRemoved },
    { Metric: 'Missing Cells (Before)', Value: cleaning.missingBefore },
    { Metric: 'Missing Cells (After)', Value: cleaning.missingAfter },
    { Metric: 'Completeness (%)', Value: eda.completenessPct },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  triggerDownload(
    new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${slugifyFilename(meta.pageTitle)}_analysis.xlsx`
  );
}

export function downloadAnalysisJson(
  meta: ScrapeMeta,
  cleaning: CleaningSummary,
  eda: EDAResult,
  cleanedRecords: DataRecord[],
  insights: AIInsightsResponse | null
) {
  const payload = {
    generatedAt: new Date().toISOString(),
    sourceMetadata: meta,
    cleaningSummary: cleaning,
    exploratoryDataAnalysis: eda,
    aiInsights: insights,
    cleanedData: cleanedRecords,
  };
  const json = JSON.stringify(payload, null, 2);
  triggerDownload(
    new Blob([json], { type: 'application/json;charset=utf-8;' }),
    `${slugifyFilename(meta.pageTitle)}_eda_results.json`
  );
}

export function buildMarkdownReport(
  meta: ScrapeMeta,
  cleaning: CleaningSummary,
  eda: EDAResult,
  insights: AIInsightsResponse | null
): string {
  const lines: string[] = [
    `# Web Scraping and Exploratory Data Analysis Report`,
    ``,
    `**Source:** ${meta.pageTitle}`,
    `**URL:** ${meta.url}`,
    `**Scraped At:** ${new Date(meta.scrapedAt).toLocaleString()}`,
    `**Extraction Method:** ${meta.strategyLabel}`,
    `**Robots.txt Status:** ${meta.robotsSummary}`,
    `**Pages Fetched:** ${meta.pagesFetched}`,
    ``,
    `---`,
    ``,
    `## 1. Dataset Overview`,
    ``,
    `- **Raw Records:** ${cleaning.rawRows}`,
    `- **Cleaned Records:** ${cleaning.cleanedRows}`,
    `- **Columns:** ${eda.columnCount} (${eda.numericColumns.length} numeric, ${eda.categoricalColumns.length} categorical, ${eda.textColumns.length} text/URL)`,
    `- **Data Completeness:** ${eda.completenessPct}% (${eda.missingCells} missing cells out of ${eda.totalCells})`,
    `- **Duplicates Removed:** ${cleaning.duplicatesRemoved}`,
    `- **Invalid Rows Removed:** ${cleaning.invalidRowsRemoved}`,
    ``,
    `## 2. Data Cleaning Summary`,
    ``,
    ...cleaning.actionsLog.map((a) => `- ${a}`),
    ``,
    `## 3. Column Profile`,
    ``,
    `| Column | Type | Non-Null | Missing | Missing % | Unique |`,
    `| --- | --- | ---: | ---: | ---: | ---: |`,
    ...eda.columnProfiles.map(
      (p) => `| ${p.name} | ${p.inferredType} | ${p.nonNullCount} | ${p.missingCount} | ${p.missingPct}% | ${p.uniqueCount} |`
    ),
    ``,
  ];

  if (eda.numericStats.length > 0) {
    lines.push(
      `## 4. Descriptive Statistics (Numeric Columns)`,
      ``,
      `| Column | Count | Mean | Median | Mode | Std Dev | Min | Max | Outliers (IQR) |`,
      `| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |`,
      ...eda.numericStats.map(
        (s) =>
          `| ${s.column} | ${s.count} | ${s.mean} | ${s.median} | ${s.mode ?? '—'} | ${s.std} | ${s.min} | ${s.max} | ${s.outlierCount} |`
      ),
      ``
    );
  }

  if (eda.strongCorrelations.length > 0) {
    lines.push(
      `## 5. Correlation Analysis (Pearson r)`,
      ``,
      `| Variable A | Variable B | Correlation (r) |`,
      `| --- | --- | ---: |`,
      ...eda.strongCorrelations.slice(0, 10).map((c) => `| ${c.colA} | ${c.colB} | ${c.r} |`),
      ``
    );
  }

  if (insights) {
    lines.push(
      `## 6. AI-Powered Analytical Insights`,
      ``,
      `### Executive Summary`,
      insights.executiveSummary,
      ``,
      `### Key Trends`,
      ...insights.keyTrends.map((t) => `- ${t}`),
      ``,
      `### Pattern Explanations`,
      ...insights.patternExplanations.map((t) => `- ${t}`),
      ``,
      `### Business Insights`,
      ...insights.businessInsights.map((t) => `- ${t}`),
      ``,
      `### Data Quality Notes`,
      ...insights.dataQualityNotes.map((t) => `- ${t}`),
      ``,
      `### Recommended Next Steps`,
      ...insights.recommendedActions.map((t) => `- ${t}`),
      ``,
      `### Conclusion`,
      insights.conclusions,
      ``
    );
  } else {
    lines.push(
      `## 6. Notes`,
      ``,
      `AI-powered insights were not generated prior to exporting this report. Open the AI Insights tab in the dashboard to add plain-English interpretations and conclusions.`,
      ``
    );
  }

  return lines.join('\n');
}

export function downloadMarkdownReport(
  meta: ScrapeMeta,
  cleaning: CleaningSummary,
  eda: EDAResult,
  insights: AIInsightsResponse | null
) {
  const md = buildMarkdownReport(meta, cleaning, eda, insights);
  triggerDownload(
    new Blob([md], { type: 'text/markdown;charset=utf-8;' }),
    `${slugifyFilename(meta.pageTitle)}_analytical_report.md`
  );
}
