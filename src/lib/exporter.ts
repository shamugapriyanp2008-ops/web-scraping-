import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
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
  return cleaned || 'smart_eda_dataset';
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

export function downloadStatsCsv(eda: EDAResult, title: string) {
  const lines: string[] = [];
  if (eda.numericStats.length > 0) {
    const headers = ['Column', 'Count', 'Missing', 'Mean', 'Median', 'Mode', 'StdDev', 'Min', 'Q1', 'Q3', 'IQR', 'Max', 'Range', 'Skewness', 'Outliers_IQR'];
    lines.push(headers.join(','));
    for (const s of eda.numericStats) {
      lines.push(
        [
          escapeCsvCell(s.column),
          s.count,
          s.missingCount,
          s.mean,
          s.median,
          s.mode ?? '',
          s.std,
          s.min,
          s.q1,
          s.q3,
          s.iqr,
          s.max,
          s.range,
          s.skewness,
          s.outlierCount,
        ].join(',')
      );
    }
  } else {
    lines.push(['Column', 'Type', 'NonNull', 'Missing', 'MissingPct', 'Unique'].join(','));
    for (const p of eda.columnProfiles) {
      lines.push(
        [escapeCsvCell(p.name), p.inferredType, p.nonNullCount, p.missingCount, p.missingPct, p.uniqueCount].join(',')
      );
    }
  }
  triggerDownload(
    new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }),
    `${slugifyFilename(title)}_statistical_summary.csv`
  );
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

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cleanedRecords, { header: columns }), 'Cleaned_Data');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rawRecords, { header: columns }), 'Raw_Data');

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

  if (eda.outlierSummaries.length > 0) {
    const outRows = eda.outlierSummaries.map((o) => ({
      Column: o.column,
      Q1: o.q1,
      Median: o.median,
      Q3: o.q3,
      IQR: o.iqr,
      Lower_Fence: o.lowerFence,
      Upper_Fence: o.upperFence,
      Outlier_Count: o.outlierCount,
      Outlier_Pct: o.outlierPct,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(outRows), 'IQR_Outliers');
  }

  const profileRows = eda.columnProfiles.map((p) => ({
    Column: p.name,
    Inferred_Type: p.inferredType,
    Non_Null: p.nonNullCount,
    Missing: p.missingCount,
    Missing_Pct: p.missingPct,
    Unique_Values: p.uniqueCount,
    Important: p.isImportant ? 'Yes' : 'No',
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
    { Metric: 'Dataset Title', Value: meta.pageTitle },
    { Metric: 'Source', Value: meta.url },
    { Metric: 'Method', Value: meta.strategyLabel },
    { Metric: 'Raw Rows', Value: cleaning.rawRows },
    { Metric: 'Cleaned Rows', Value: cleaning.cleanedRows },
    { Metric: 'Duplicates Removed', Value: cleaning.duplicatesRemoved },
    { Metric: 'Invalid Rows Removed', Value: cleaning.invalidRowsRemoved },
    { Metric: 'Missing Cells (Before)', Value: cleaning.missingBefore },
    { Metric: 'Missing Cells (After)', Value: cleaning.missingAfter },
    { Metric: 'Outliers Detected (IQR)', Value: cleaning.outliersDetectedBefore },
    { Metric: 'Completeness (%)', Value: eda.completenessPct },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  triggerDownload(
    new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${slugifyFilename(meta.pageTitle)}_smart_eda.xlsx`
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
  triggerDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' }),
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
    `# Smart EDA – Analytical Report`,
    ``,
    `**Dataset:** ${meta.pageTitle}`,
    `**Source:** ${meta.url}`,
    `**Generated At:** ${new Date().toLocaleString()}`,
    `**Method:** ${meta.strategyLabel}`,
    ``,
    `## 1. Dataset Overview`,
    `- **Raw Records:** ${cleaning.rawRows}`,
    `- **Cleaned Records:** ${cleaning.cleanedRows}`,
    `- **Columns:** ${eda.columnCount} (${eda.numericColumns.length} numeric, ${eda.categoricalColumns.length} categorical, ${eda.textColumns.length} text/URL)`,
    `- **Data Completeness:** ${eda.completenessPct}% (${eda.missingCells} missing cells out of ${eda.totalCells})`,
    `- **Duplicates Removed:** ${cleaning.duplicatesRemoved}`,
    `- **Outliers Detected (IQR):** ${cleaning.outliersDetectedBefore}`,
    ``,
    `## 2. Cleaning Summary`,
    ...cleaning.actionsLog.map((a) => `- ${a}`),
    ``,
    `## 3. Column Profile`,
    `| Column | Type | Non-Null | Missing | Missing % | Unique |`,
    `| --- | --- | ---: | ---: | ---: | ---: |`,
    ...eda.columnProfiles.map(
      (p) => `| ${p.name} | ${p.inferredType} | ${p.nonNullCount} | ${p.missingCount} | ${p.missingPct}% | ${p.uniqueCount} |`
    ),
    ``,
  ];

  if (eda.numericStats.length > 0) {
    lines.push(
      `## 4. Descriptive Statistics`,
      `| Column | Count | Mean | Median | Mode | Std Dev | Min | Max | Outliers |`,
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
      `| Variable A | Variable B | r |`,
      `| --- | --- | ---: |`,
      ...eda.strongCorrelations.slice(0, 10).map((c) => `| ${c.colA} | ${c.colB} | ${c.r} |`),
      ``
    );
  }

  if (insights) {
    lines.push(
      `## 6. AI-Powered Insights`,
      `### Executive Summary`,
      insights.executiveSummary,
      ``,
      `### Key Findings & Trends`,
      ...insights.keyTrends.map((t) => `- ${t}`),
      ``,
      `### Pattern Explanations`,
      ...insights.patternExplanations.map((t) => `- ${t}`),
      ``,
      `### Business Insights`,
      ...insights.businessInsights.map((t) => `- ${t}`),
      ``,
      `### Recommendations`,
      ...insights.recommendedActions.map((t) => `- ${t}`),
      ``,
      `### Conclusion`,
      insights.conclusions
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
    `${slugifyFilename(meta.pageTitle)}_eda_report.md`
  );
}

export function downloadEdaPdf(
  meta: ScrapeMeta,
  cleaning: CleaningSummary,
  eda: EDAResult,
  insights: AIInsightsResponse | null
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 48;

  // Title header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text('Smart EDA – Analytical Report', 40, y);
  y += 20;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Dataset: ${meta.pageTitle}`, 40, y);
  y += 14;
  doc.text(`Source: ${meta.strategyLabel}  |  Generated: ${new Date().toLocaleString()}`, 40, y);
  y += 20;

  // Section 1: Overview & Cleaning
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Dataset Overview & Cleaning Summary', 40, y);
  y += 8;

  autoTable(doc, {
    startY: y,
    margin: { left: 40, right: 40 },
    head: [['Metric', 'Value', 'Metric', 'Value']],
    body: [
      ['Raw Rows', String(cleaning.rawRows), 'Cleaned Rows', String(cleaning.cleanedRows)],
      ['Columns', String(eda.columnCount), 'Completeness', `${eda.completenessPct}%`],
      ['Numeric Columns', String(eda.numericColumns.length), 'Categorical Columns', String(eda.categoricalColumns.length)],
      ['Duplicates Removed', String(cleaning.duplicatesRemoved), 'Missing After Clean', String(eda.missingCells)],
      ['Outliers Detected (IQR)', String(cleaning.outliersDetectedBefore), 'Outliers Capped/Removed', String(cleaning.outliersCappedCount + cleaning.outlierRowsRemoved)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [29, 78, 216], fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 5 },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;

  // Section 2: Column Profile
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('2. Column Schema & Missing Profile', 40, y);
  y += 8;

  autoTable(doc, {
    startY: y,
    margin: { left: 40, right: 40 },
    head: [['Column', 'Type', 'Non-Null', 'Missing', 'Missing %', 'Unique']],
    body: eda.columnProfiles.slice(0, 25).map((p) => [
      p.name,
      p.inferredType,
      String(p.nonNullCount),
      String(p.missingCount),
      `${p.missingPct}%`,
      String(p.uniqueCount),
    ]),
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 4 },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;

  // Section 3: Descriptive Statistics
  if (eda.numericStats.length > 0) {
    if (y > 660) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('3. Descriptive Statistics & IQR Outliers', 40, y);
    y += 8;

    autoTable(doc, {
      startY: y,
      margin: { left: 40, right: 40 },
      head: [['Column', 'Mean', 'Median', 'Std', 'Min', 'Q1', 'Q3', 'Max', 'Outliers']],
      body: eda.numericStats.map((s) => [
        s.column,
        String(s.mean),
        String(s.median),
        String(s.std),
        String(s.min),
        String(s.q1),
        String(s.q3),
        String(s.max),
        String(s.outlierCount),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [29, 78, 216], fontSize: 8 },
      styles: { fontSize: 7.5, cellPadding: 3.5 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  }

  // Section 4: Top Correlations
  if (eda.strongCorrelations.length > 0) {
    if (y > 660) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('4. Pearson Correlation Highlights', 40, y);
    y += 8;

    autoTable(doc, {
      startY: y,
      margin: { left: 40, right: 40 },
      head: [['Variable A', 'Variable B', 'Pearson r', 'Strength']],
      body: eda.strongCorrelations.slice(0, 12).map((c) => {
        const abs = Math.abs(c.r);
        const strength = abs >= 0.7 ? 'Strong' : abs >= 0.4 ? 'Moderate' : abs >= 0.2 ? 'Weak' : 'Negligible';
        return [c.colA, c.colB, c.r > 0 ? `+${c.r.toFixed(3)}` : c.r.toFixed(3), strength];
      }),
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42], fontSize: 8.5 },
      styles: { fontSize: 8, cellPadding: 4 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  }

  // Section 5: AI Insights
  if (insights) {
    if (y > 600) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('5. AI-Powered Analytical Insights', 40, y);
    y += 16;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    const execLines = doc.splitTextToSize(insights.executiveSummary, pageWidth - 80);
    doc.text(execLines, 40, y);
    y += execLines.length * 12 + 12;

    const addList = (heading: string, items: string[]) => {
      if (y > 700) {
        doc.addPage();
        y = 48;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(heading, 40, y);
      y += 13;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      for (const item of items) {
        const wrapped = doc.splitTextToSize(`• ${item}`, pageWidth - 92);
        if (y + wrapped.length * 11 > 790) {
          doc.addPage();
          y = 48;
        }
        doc.text(wrapped, 48, y);
        y += wrapped.length * 11 + 3;
      }
      y += 6;
    };

    addList('Key Trends', insights.keyTrends);
    addList('Pattern Explanations', insights.patternExplanations);
    addList('Business Insights', insights.businessInsights);
    addList('Recommendations', insights.recommendedActions);

    const concLines = doc.splitTextToSize(`Conclusion: ${insights.conclusions}`, pageWidth - 80);
    if (y + concLines.length * 11 > 790) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'italic');
    doc.text(concLines, 40, y);
  }

  doc.save(`${slugifyFilename(meta.pageTitle)}_smart_eda_report.pdf`);
}

/**
 * Serializes the first <svg> inside a container element into a crisp PNG download.
 */
export function exportContainerSvgAsPng(containerEl: HTMLElement | null, filename: string): boolean {
  if (!containerEl) return false;
  const svgEl = containerEl.querySelector('svg');
  if (!svgEl) return false;

  const rect = svgEl.getBoundingClientRect();
  const width = Math.max(400, Math.round(rect.width || 640));
  const height = Math.max(260, Math.round(rect.height || 360));

  const cloned = svgEl.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('width', String(width));
  cloned.setAttribute('height', String(height));

  const svgStr = new XMLSerializer().serializeToString(cloned);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((pngBlob) => {
        if (pngBlob) triggerDownload(pngBlob, `${slugifyFilename(filename)}.png`);
        URL.revokeObjectURL(url);
      }, 'image/png');
    } else {
      URL.revokeObjectURL(url);
    }
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
  return true;
}
