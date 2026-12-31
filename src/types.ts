export type DataRecord = Record<string, string | number | boolean | null>;

export interface ScrapeMeta {
  url: string;
  finalUrl: string;
  pageTitle: string;
  pageDescription: string;
  sourceKind?: 'upload' | 'scrape';
  fileName?: string;
  fileSizeBytes?: number;
  sheetName?: string;
  availableSheets?: string[];
  httpStatus: number;
  fetchDurationMs: number;
  strategy: 'table' | 'catalog' | 'quotes' | 'hackernews' | 'articles' | 'headings' | 'upload';
  strategyLabel: string;
  pagesFetched: number;
  robotsAllowed: boolean;
  robotsSummary: string;
  totalRecords: number;
  columns: string[];
  availableTables?: Array<{ index: number; label: string; rows: number; cols: number }>;
  selectedTableIndex?: number;
  scrapedAt: string;
  notes: string[];
}

export interface ScrapeResult {
  meta: ScrapeMeta;
  records: DataRecord[];
}

export type MissingStrategy = 'keep' | 'fill_median_mode' | 'fill_mean_mode' | 'drop_rows';
export type OutlierTreatment = 'keep' | 'cap' | 'remove';

export interface CleaningOptions {
  removeDuplicates: boolean;
  trimWhitespace: boolean;
  stripSpecialChars: boolean;
  normalizeCasing: boolean;
  convertDataTypes: boolean;
  removeInvalidRows: boolean;
  missingStrategy: MissingStrategy;
  outlierTreatment: OutlierTreatment;
}

export interface ColumnConversionInfo {
  column: string;
  fromType: string;
  toType: 'number' | 'text' | 'url' | 'date';
  convertedCount: number;
}

export interface CleaningSummary {
  rawRows: number;
  cleanedRows: number;
  rawColumns: number;
  cleanedColumns: number;
  duplicatesRemoved: number;
  invalidRowsRemoved: number;
  rowsDroppedForMissing: number;
  missingFilledCount: number;
  whitespaceNormalizedCount: number;
  specialCharsCleanedCount: number;
  caseNormalizedCount: number;
  outliersDetectedBefore: number;
  outliersCappedCount: number;
  outlierRowsRemoved: number;
  missingBefore: number;
  missingAfter: number;
  conversions: ColumnConversionInfo[];
  actionsLog: string[];
}

export interface ColumnProfile {
  name: string;
  inferredType: 'number' | 'categorical' | 'text' | 'url' | 'date';
  nonNullCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  sampleValue: string;
  isImportant: boolean;
  importanceReason?: string;
}

export interface OutlierSummary {
  column: string;
  count: number;
  q1: number;
  median: number;
  q3: number;
  iqr: number;
  lowerFence: number;
  upperFence: number;
  min: number;
  max: number;
  whiskerLow: number;
  whiskerHigh: number;
  outlierCount: number;
  outlierPct: number;
  outlierValues: number[];
}

export interface NumericStats {
  column: string;
  count: number;
  missingCount: number;
  mean: number;
  median: number;
  mode: number | null;
  std: number;
  min: number;
  q1: number;
  q3: number;
  iqr: number;
  max: number;
  range: number;
  skewness: number;
  outlierCount: number;
  sum: number;
  histogram: Array<{ bin: string; start: number; end: number; count: number }>;
}

export interface CategoryDistribution {
  column: string;
  uniqueCount: number;
  values: Array<{ label: string; count: number; pct: number }>;
}

export interface CorrelationPair {
  colA: string;
  colB: string;
  r: number;
}

export interface EDAResult {
  rowCount: number;
  columnCount: number;
  totalCells: number;
  missingCells: number;
  missingPct: number;
  completenessPct: number;
  duplicateRowsRemaining: number;
  numericColumns: string[];
  categoricalColumns: string[];
  textColumns: string[];
  importantColumns: Array<{ name: string; reason: string }>;
  columnProfiles: ColumnProfile[];
  numericStats: NumericStats[];
  outlierSummaries: OutlierSummary[];
  categoryDistributions: CategoryDistribution[];
  correlationColumns: string[];
  correlationMatrix: number[][];
  strongCorrelations: CorrelationPair[];
}

export interface AIInsightsResponse {
  executiveSummary: string;
  keyTrends: string[];
  patternExplanations: string[];
  businessInsights: string[];
  dataQualityNotes: string[];
  recommendedActions: string[];
  conclusions: string;
}

export type ActiveSection =
  | 'overview'
  | 'upload'
  | 'scraper'
  | 'cleaning'
  | 'eda'
  | 'charts'
  | 'insights'
  | 'export';
