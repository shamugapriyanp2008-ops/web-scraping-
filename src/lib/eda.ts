import type {
  CategoryDistribution,
  CleaningSummary,
  ColumnProfile,
  CorrelationPair,
  DataRecord,
  EDAResult,
  NumericStats,
  OutlierSummary,
  ScrapeMeta,
} from '../types';

function isMissing(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number') return !Number.isFinite(val);
  if (typeof val === 'string') return val.trim() === '';
  return false;
}

function round(val: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] !== undefined
    ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
    : sorted[base];
}

function computeMode(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const counts = new Map<number, number>();
  let maxFreq = 0;
  let mode: number | null = null;
  for (const n of nums) {
    const key = round(n, 2);
    const f = (counts.get(key) || 0) + 1;
    counts.set(key, f);
    if (f > maxFreq) {
      maxFreq = f;
      mode = key;
    }
  }
  return maxFreq > 1 ? mode : null;
}

function buildHistogram(values: number[], targetBins = 10): NumericStats['histogram'] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) {
    return [{ bin: `${round(min, 1)}`, start: min, end: max, count: values.length }];
  }
  const bins = Math.min(targetBins, Math.max(4, Math.ceil(Math.sqrt(values.length))));
  const step = (max - min) / bins;
  const result = Array.from({ length: bins }, (_, i) => {
    const start = min + i * step;
    const end = i === bins - 1 ? max : start + step;
    return {
      bin: `${round(start, 1)}–${round(end, 1)}`,
      start: round(start, 2),
      end: round(end, 2),
      count: 0,
    };
  });
  for (const v of values) {
    let idx = Math.floor((v - min) / step);
    if (idx >= bins) idx = bins - 1;
    if (idx < 0) idx = 0;
    result[idx].count += 1;
  }
  return result;
}

function pearsonCorrelation(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 3) return 0;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const denom = Math.sqrt(denX * denY);
  if (denom === 0) return 0;
  return round(num / denom, 3);
}

export function performEDA(records: DataRecord[], columns: string[]): EDAResult {
  const rowCount = records.length;
  const columnCount = columns.length;
  const totalCells = rowCount * columnCount;

  let missingCells = 0;
  const columnProfiles: ColumnProfile[] = [];
  const numericColumns: string[] = [];
  const categoricalColumns: string[] = [];
  const textColumns: string[] = [];
  const numericStats: NumericStats[] = [];
  const outlierSummaries: OutlierSummary[] = [];
  const categoryDistributions: CategoryDistribution[] = [];

  for (const col of columns) {
    const values = records.map((r) => r[col]);
    const nonNull = values.filter((v) => !isMissing(v));
    const missingCount = rowCount - nonNull.length;
    missingCells += missingCount;
    const uniqueSet = new Set(nonNull.map((v) => String(v)));
    const uniqueCount = uniqueSet.size;

    const numValues = nonNull.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const strValues = nonNull.map((v) => String(v));
    const urlHits = strValues.filter((s) => /^https?:\/\//i.test(s)).length;
    const dateHits = strValues.filter((s) => /^\d{4}-\d{2}-\d{2}/.test(s)).length;
    const avgLen = strValues.length > 0 ? strValues.reduce((a, s) => a + s.length, 0) / strValues.length : 0;

    let inferredType: ColumnProfile['inferredType'] = 'text';
    if (nonNull.length > 0 && numValues.length / nonNull.length >= 0.75) {
      inferredType = 'number';
      numericColumns.push(col);
    } else if (nonNull.length > 0 && urlHits / nonNull.length >= 0.6) {
      inferredType = 'url';
      textColumns.push(col);
    } else if (nonNull.length > 0 && dateHits / nonNull.length >= 0.6) {
      inferredType = 'date';
      categoricalColumns.push(col);
    } else if (
      uniqueCount >= 1 &&
      uniqueCount <= Math.min(25, Math.max(8, Math.floor(rowCount * 0.65))) &&
      avgLen <= 50
    ) {
      inferredType = 'categorical';
      categoricalColumns.push(col);
    } else {
      inferredType = 'text';
      textColumns.push(col);
    }

    const missingPct = rowCount > 0 ? round((missingCount / rowCount) * 100, 1) : 0;

    let isImportant = false;
    let importanceReason: string | undefined;
    if (inferredType === 'number' && uniqueCount > 2 && missingPct < 30) {
      isImportant = true;
      importanceReason = 'Numeric feature with strong completeness and variance';
    } else if (inferredType === 'categorical' && uniqueCount >= 2 && uniqueCount <= 15 && missingPct < 25) {
      isImportant = true;
      importanceReason = 'Key grouping dimension for segmented comparison';
    } else if (inferredType === 'date' && uniqueCount >= 2) {
      isImportant = true;
      importanceReason = 'Time dimension useful for trend analysis';
    }

    columnProfiles.push({
      name: col,
      inferredType,
      nonNullCount: nonNull.length,
      missingCount,
      missingPct,
      uniqueCount,
      sampleValue: nonNull[0] !== undefined ? String(nonNull[0]).slice(0, 60) : '',
      isImportant,
      importanceReason,
    });

    if (inferredType === 'number' && numValues.length > 0) {
      const sorted = [...numValues].sort((a, b) => a - b);
      const n = sorted.length;
      const sum = sorted.reduce((a, b) => a + b, 0);
      const mean = sum / n;
      const variance = n > 1 ? sorted.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0;
      const std = Math.sqrt(variance);
      const min = sorted[0];
      const max = sorted[n - 1];
      const q1 = quantile(sorted, 0.25);
      const median = quantile(sorted, 0.5);
      const q3 = quantile(sorted, 0.75);
      const iqr = q3 - q1;
      const lowerFence = q1 - 1.5 * iqr;
      const upperFence = q3 + 1.5 * iqr;
      const outlierVals = sorted.filter((v) => iqr > 0 && (v < lowerFence || v > upperFence));
      const inliers = sorted.filter((v) => iqr === 0 || (v >= lowerFence && v <= upperFence));
      const whiskerLow = inliers.length > 0 ? inliers[0] : min;
      const whiskerHigh = inliers.length > 0 ? inliers[inliers.length - 1] : max;
      const skewness =
        std > 0 && n > 2
          ? sorted.reduce((a, b) => a + ((b - mean) / std) ** 3, 0) * (n / ((n - 1) * (n - 2)))
          : 0;

      numericStats.push({
        column: col,
        count: n,
        missingCount,
        mean: round(mean, 2),
        median: round(median, 2),
        mode: computeMode(numValues),
        std: round(std, 2),
        min: round(min, 2),
        q1: round(q1, 2),
        q3: round(q3, 2),
        iqr: round(iqr, 2),
        max: round(max, 2),
        range: round(max - min, 2),
        skewness: round(skewness, 2),
        outlierCount: outlierVals.length,
        sum: round(sum, 2),
        histogram: buildHistogram(numValues),
      });

      outlierSummaries.push({
        column: col,
        count: n,
        q1: round(q1, 2),
        median: round(median, 2),
        q3: round(q3, 2),
        iqr: round(iqr, 2),
        lowerFence: round(lowerFence, 2),
        upperFence: round(upperFence, 2),
        min: round(min, 2),
        max: round(max, 2),
        whiskerLow: round(whiskerLow, 2),
        whiskerHigh: round(whiskerHigh, 2),
        outlierCount: outlierVals.length,
        outlierPct: round((outlierVals.length / n) * 100, 1),
        outlierValues: outlierVals.slice(0, 60).map((v) => round(v, 2)),
      });
    }

    if (inferredType === 'categorical' || (inferredType === 'text' && uniqueCount > 1 && uniqueCount <= 15)) {
      const freq = new Map<string, number>();
      for (const s of strValues) {
        freq.set(s, (freq.get(s) || 0) + 1);
      }
      const sortedEntries = Array.from(freq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 15)
        .map(([label, count]) => ({
          label,
          count,
          pct: nonNull.length > 0 ? round((count / nonNull.length) * 100, 1) : 0,
        }));
      categoryDistributions.push({
        column: col,
        uniqueCount,
        values: sortedEntries,
      });
    }
  }

  const seen = new Set<string>();
  let duplicateRowsRemaining = 0;
  for (const row of records) {
    const sig = columns.map((c) => String(row[c] ?? '').toLowerCase().trim()).join('\u001f');
    if (seen.has(sig)) duplicateRowsRemaining += 1;
    else seen.add(sig);
  }

  const correlationColumns = numericStats
    .filter((s) => s.std > 0 && s.count >= 3)
    .map((s) => s.column)
    .slice(0, 10);
  const correlationMatrix: number[][] = correlationColumns.map(() =>
    Array.from({ length: correlationColumns.length }, () => 0)
  );
  const strongCorrelations: CorrelationPair[] = [];

  for (let i = 0; i < correlationColumns.length; i += 1) {
    for (let j = 0; j < correlationColumns.length; j += 1) {
      if (i === j) {
        correlationMatrix[i][j] = 1;
      } else if (j > i) {
        const colA = correlationColumns[i];
        const colB = correlationColumns[j];
        const xs: number[] = [];
        const ys: number[] = [];
        for (const row of records) {
          const a = row[colA];
          const b = row[colB];
          if (typeof a === 'number' && Number.isFinite(a) && typeof b === 'number' && Number.isFinite(b)) {
            xs.push(a);
            ys.push(b);
          }
        }
        const r = pearsonCorrelation(xs, ys);
        correlationMatrix[i][j] = r;
        correlationMatrix[j][i] = r;
        strongCorrelations.push({ colA, colB, r });
      }
    }
  }

  strongCorrelations.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));

  const importantColumns = columnProfiles
    .filter((p) => p.isImportant && p.importanceReason)
    .slice(0, 8)
    .map((p) => ({ name: p.name, reason: p.importanceReason! }));

  const missingPct = totalCells > 0 ? round((missingCells / totalCells) * 100, 1) : 0;

  return {
    rowCount,
    columnCount,
    totalCells,
    missingCells,
    missingPct,
    completenessPct: round(100 - missingPct, 1),
    duplicateRowsRemaining,
    numericColumns,
    categoricalColumns,
    textColumns,
    importantColumns,
    columnProfiles,
    numericStats,
    outlierSummaries,
    categoryDistributions,
    correlationColumns,
    correlationMatrix,
    strongCorrelations,
  };
}

export function buildInsightsPayload(
  meta: ScrapeMeta,
  cleaning: CleaningSummary,
  eda: EDAResult,
  cleanedRecords: DataRecord[]
) {
  return {
    sourceUrl: meta.url,
    pageTitle: meta.pageTitle,
    strategyLabel: meta.strategyLabel,
    rowCount: eda.rowCount,
    columnCount: eda.columnCount,
    duplicatesRemoved: cleaning.duplicatesRemoved,
    missingCellsCount: eda.missingCells,
    numericStats: eda.numericStats.map((s) => ({
      column: s.column,
      count: s.count,
      mean: s.mean,
      median: s.median,
      std: s.std,
      min: s.min,
      max: s.max,
    })),
    topCategories: eda.categoryDistributions.slice(0, 4).map((d) => ({
      column: d.column,
      values: d.values.slice(0, 6).map((v) => ({ label: v.label, count: v.count })),
    })),
    strongCorrelations: eda.strongCorrelations.slice(0, 6),
    sampleRows: cleanedRecords.slice(0, 8),
  };
}

export function computeGroupSummary(
  records: DataRecord[],
  catCol: string,
  numCol: string
): Array<{ category: string; count: number; mean: number; median: number; min: number; max: number }> {
  const buckets = new Map<string, number[]>();
  for (const row of records) {
    const rawCat = row[catCol];
    const num = row[numCol];
    if (typeof num !== 'number' || !Number.isFinite(num)) continue;
    const key = rawCat === null || rawCat === undefined || String(rawCat).trim() === '' ? 'Missing' : String(rawCat);
    const list = buckets.get(key) || [];
    list.push(num);
    buckets.set(key, list);
  }
  return Array.from(buckets.entries())
    .map(([category, vals]) => {
      const sorted = [...vals].sort((a, b) => a - b);
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      return {
        category,
        count: vals.length,
        mean: round(mean, 2),
        median: round(quantile(sorted, 0.5), 2),
        min: round(sorted[0], 2),
        max: round(sorted[sorted.length - 1], 2),
      };
    })
    .sort((a, b) => b.mean - a.mean)
    .slice(0, 12);
}

export function computeCrossTab(
  records: DataRecord[],
  rowCol: string,
  colCol: string
): { rows: string[]; cols: string[]; matrix: Record<string, Record<string, number>>; rowTotals: Record<string, number> } {
  const rowCounts = new Map<string, number>();
  const colCounts = new Map<string, number>();
  const matrix: Record<string, Record<string, number>> = {};

  for (const r of records) {
    const rk = r[rowCol] === null || r[rowCol] === undefined || String(r[rowCol]).trim() === '' ? 'Missing' : String(r[rowCol]);
    const ck = r[colCol] === null || r[colCol] === undefined || String(r[colCol]).trim() === '' ? 'Missing' : String(r[colCol]);
    rowCounts.set(rk, (rowCounts.get(rk) || 0) + 1);
    colCounts.set(ck, (colCounts.get(ck) || 0) + 1);
    if (!matrix[rk]) matrix[rk] = {};
    matrix[rk][ck] = (matrix[rk][ck] || 0) + 1;
  }

  const rows = Array.from(rowCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k]) => k);
  const cols = Array.from(colCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k);
  const rowTotals: Record<string, number> = {};
  for (const rk of rows) {
    rowTotals[rk] = cols.reduce((acc, ck) => acc + (matrix[rk]?.[ck] || 0), 0);
  }
  return { rows, cols, matrix, rowTotals };
}
