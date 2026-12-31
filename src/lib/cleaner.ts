import type {
  CleaningOptions,
  CleaningSummary,
  ColumnConversionInfo,
  DataRecord,
} from '../types';

export const DEFAULT_CLEANING_OPTIONS: CleaningOptions = {
  removeDuplicates: true,
  trimWhitespace: true,
  stripSpecialChars: true,
  normalizeCasing: false,
  convertDataTypes: true,
  removeInvalidRows: true,
  missingStrategy: 'keep',
  outlierTreatment: 'keep',
};

function isMissingValue(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number') return !Number.isFinite(val);
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    return (
      s === '' ||
      s === 'n/a' ||
      s === 'na' ||
      s === 'null' ||
      s === 'none' ||
      s === 'nan' ||
      s === '-' ||
      s === '—' ||
      s === '?'
    );
  }
  return false;
}

function isUrlString(val: string): boolean {
  return /^https?:\/\/\S+$/i.test(val.trim());
}

function tryParseNumeric(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || isUrlString(trimmed)) return null;

  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return null;
  if (/^\d{4}\s*[-–]\s*\d{4}$/.test(trimmed)) return null;

  const fracMatch = trimmed.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    return Number.isFinite(num) ? num : null;
  }

  const suffixMatch = trimmed.match(/^[$£€₹¥]?\s*(-?\d+(?:\.\d+)?)\s*([KMBkmb])$/);
  if (suffixMatch) {
    const base = Number(suffixMatch[1]);
    const mult =
      suffixMatch[2].toUpperCase() === 'K'
        ? 1_000
        : suffixMatch[2].toUpperCase() === 'M'
          ? 1_000_000
          : 1_000_000_000;
    return Number.isFinite(base) ? Number((base * mult).toFixed(4)) : null;
  }

  const stripped = trimmed
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[$£€₹¥]/g, '')
    .replace(/,/g, '')
    .replace(/%$/, '')
    .replace(/\s+/g, '')
    .replace(/^(USD|EUR|GBP|INR|CAD|AUD)/i, '');

  if (!stripped || !/^-?\d+(?:\.\d+)?$/.test(stripped)) return null;
  const parsed = Number(stripped);
  return Number.isFinite(parsed) ? parsed : null;
}

function cleanStringSpecialChars(str: string): string {
  return str
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\[\d+\]/g, '')
    .replace(/[†‡§¶★☆•·]+$/g, '')
    .replace(/^["“”]+|["“”]+$/g, '');
}

function toTitleCase(str: string): string {
  return str
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

function countMissingCells(records: DataRecord[], columns: string[]): number {
  let count = 0;
  for (const row of records) {
    for (const col of columns) {
      if (isMissingValue(row[col])) count += 1;
    }
  }
  return count;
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

function computeMedian(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return quantile(sorted, 0.5);
}

function computeMean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function computeModeString(values: string[]): string | null {
  const freq = new Map<string, number>();
  let best: string | null = null;
  let bestCount = 0;
  for (const v of values) {
    const c = (freq.get(v) || 0) + 1;
    freq.set(v, c);
    if (c > bestCount) {
      bestCount = c;
      best = v;
    }
  }
  return best;
}

export function cleanDataset(
  rawRecords: DataRecord[],
  columns: string[],
  options: CleaningOptions
): { cleanedRecords: DataRecord[]; summary: CleaningSummary } {
  const actionsLog: string[] = [];
  const missingBefore = countMissingCells(rawRecords, columns);

  let whitespaceNormalizedCount = 0;
  let specialCharsCleanedCount = 0;
  let caseNormalizedCount = 0;

  // Step 1: Deep copy + string normalization
  let working: DataRecord[] = rawRecords.map((row) => {
    const copy: DataRecord = {};
    for (const col of columns) {
      const val = row[col];
      if (val === undefined) {
        copy[col] = null;
        continue;
      }
      if (typeof val === 'string') {
        let next = val;
        if (options.trimWhitespace) {
          const trimmed = next.replace(/\s+/g, ' ').trim();
          if (trimmed !== next) whitespaceNormalizedCount += 1;
          next = trimmed;
        }
        if (options.stripSpecialChars && !isUrlString(next)) {
          const cleaned = cleanStringSpecialChars(next).trim();
          if (cleaned !== next) specialCharsCleanedCount += 1;
          next = cleaned;
        }
        copy[col] = isMissingValue(next) ? null : next;
      } else {
        copy[col] = isMissingValue(val) ? null : val;
      }
    }
    return copy;
  });

  if (options.trimWhitespace && whitespaceNormalizedCount > 0) {
    actionsLog.push(`Normalized whitespace across ${whitespaceNormalizedCount} cell(s).`);
  }
  if (options.stripSpecialChars && specialCharsCleanedCount > 0) {
    actionsLog.push(`Removed stray symbols/citations in ${specialCharsCleanedCount} cell(s).`);
  }

  // Optional casing standardization for low-cardinality categorical columns
  if (options.normalizeCasing) {
    for (const col of columns) {
      const strs = working
        .map((r) => r[col])
        .filter((v): v is string => typeof v === 'string' && !isUrlString(v) && v.length <= 45);
      if (strs.length === 0) continue;
      const rawUnique = new Set(strs);
      const lowerUnique = new Set(strs.map((s) => s.toLowerCase()));
      if (lowerUnique.size < rawUnique.size || lowerUnique.size <= 30) {
        for (const row of working) {
          if (typeof row[col] === 'string' && !isUrlString(row[col] as string)) {
            const orig = row[col] as string;
            const norm = toTitleCase(orig);
            if (norm !== orig) {
              row[col] = norm;
              caseNormalizedCount += 1;
            }
          }
        }
      }
    }
    if (caseNormalizedCount > 0) {
      actionsLog.push(`Standardized inconsistent casing across ${caseNormalizedCount} categorical cell(s).`);
    }
  }

  // Step 2: Remove invalid rows (>75% missing or completely blank)
  let invalidRowsRemoved = 0;
  if (options.removeInvalidRows && columns.length > 0) {
    const maxMissingAllowed = Math.max(1, Math.floor(columns.length * 0.75));
    const filtered = working.filter((row) => {
      const miss = columns.reduce((acc, col) => acc + (isMissingValue(row[col]) ? 1 : 0), 0);
      return miss < columns.length && miss <= maxMissingAllowed;
    });
    invalidRowsRemoved = working.length - filtered.length;
    working = filtered;
    if (invalidRowsRemoved > 0) {
      actionsLog.push(`Removed ${invalidRowsRemoved} invalid or mostly empty row(s).`);
    }
  }

  // Step 3: Remove exact duplicates
  let duplicatesRemoved = 0;
  if (options.removeDuplicates) {
    const seen = new Set<string>();
    const deduped: DataRecord[] = [];
    for (const row of working) {
      const sig = columns
        .map((c) => String(row[c] ?? '').toLowerCase().trim())
        .join('\u001f');
      if (seen.has(sig)) {
        duplicatesRemoved += 1;
      } else {
        seen.add(sig);
        deduped.push(row);
      }
    }
    working = deduped;
    if (duplicatesRemoved > 0) {
      actionsLog.push(`Removed ${duplicatesRemoved} duplicate record(s).`);
    }
  }

  // Step 4: Automatic data type conversion
  const conversions: ColumnConversionInfo[] = [];
  if (options.convertDataTypes) {
    for (const col of columns) {
      const nonNullValues = working.map((r) => r[col]).filter((v) => !isMissingValue(v));
      if (nonNullValues.length === 0) continue;

      const parsedNumbers = nonNullValues.map((v) => tryParseNumeric(v));
      const numericHits = parsedNumbers.filter((n) => n !== null).length;

      if (numericHits / nonNullValues.length >= 0.7) {
        let convertedCount = 0;
        for (const row of working) {
          if (typeof row[col] === 'string') {
            const num = tryParseNumeric(row[col]);
            if (num !== null) {
              row[col] = num;
              convertedCount += 1;
            }
          }
        }
        if (convertedCount > 0) {
          conversions.push({
            column: col,
            fromType: 'text',
            toType: 'number',
            convertedCount,
          });
        }
      }
    }
    if (conversions.length > 0) {
      actionsLog.push(
        `Converted ${conversions.length} column(s) to numeric type (${conversions.map((c) => c.column).join(', ')}).`
      );
    }
  }

  // Step 5: Missing value handling
  let rowsDroppedForMissing = 0;
  let missingFilledCount = 0;

  if (options.missingStrategy === 'drop_rows') {
    const kept = working.filter((row) => columns.every((col) => !isMissingValue(row[col])));
    rowsDroppedForMissing = working.length - kept.length;
    working = kept;
    if (rowsDroppedForMissing > 0) {
      actionsLog.push(`Dropped ${rowsDroppedForMissing} row(s) containing missing values.`);
    }
  } else if (options.missingStrategy === 'fill_median_mode' || options.missingStrategy === 'fill_mean_mode') {
    const useMean = options.missingStrategy === 'fill_mean_mode';
    for (const col of columns) {
      const nums: number[] = [];
      const strs: string[] = [];
      for (const row of working) {
        const v = row[col];
        if (!isMissingValue(v)) {
          if (typeof v === 'number') nums.push(v);
          else strs.push(String(v));
        }
      }
      if (nums.length > 0 && nums.length >= strs.length) {
        const fillVal = Number((useMean ? computeMean(nums) : computeMedian(nums)).toFixed(2));
        for (const row of working) {
          if (isMissingValue(row[col])) {
            row[col] = fillVal;
            missingFilledCount += 1;
          }
        }
      } else if (strs.length > 0) {
        const modeVal = computeModeString(strs) || 'Unknown';
        for (const row of working) {
          if (isMissingValue(row[col])) {
            row[col] = modeVal;
            missingFilledCount += 1;
          }
        }
      }
    }
    if (missingFilledCount > 0) {
      actionsLog.push(
        `Imputed ${missingFilledCount} missing cell(s) using column ${useMean ? 'mean' : 'median'}/mode.`
      );
    }
  }

  // Step 6: IQR Outlier detection & optional treatment
  let outliersDetectedBefore = 0;
  let outliersCappedCount = 0;
  let outlierRowsRemoved = 0;

  const numericCols = columns.filter((col) => {
    const vals = working.map((r) => r[col]).filter((v) => !isMissingValue(v));
    if (vals.length < 4) return false;
    const nums = vals.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    return nums.length / vals.length >= 0.75;
  });

  const fences = new Map<string, { low: number; high: number }>();
  for (const col of numericCols) {
    const nums = working
      .map((r) => r[col])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
      .sort((a, b) => a - b);
    if (nums.length < 4) continue;
    const q1 = quantile(nums, 0.25);
    const q3 = quantile(nums, 0.75);
    const iqr = q3 - q1;
    if (iqr === 0) continue;
    const low = q1 - 1.5 * iqr;
    const high = q3 + 1.5 * iqr;
    fences.set(col, { low, high });
    for (const v of nums) {
      if (v < low || v > high) outliersDetectedBefore += 1;
    }
  }

  if (options.outlierTreatment === 'cap' && fences.size > 0) {
    for (const [col, { low, high }] of fences.entries()) {
      const capLow = Number(low.toFixed(2));
      const capHigh = Number(high.toFixed(2));
      for (const row of working) {
        const v = row[col];
        if (typeof v === 'number' && Number.isFinite(v)) {
          if (v < low) {
            row[col] = capLow;
            outliersCappedCount += 1;
          } else if (v > high) {
            row[col] = capHigh;
            outliersCappedCount += 1;
          }
        }
      }
    }
    if (outliersCappedCount > 0) {
      actionsLog.push(`Capped (Winsorized) ${outliersCappedCount} outlier value(s) to IQR fences.`);
    }
  } else if (options.outlierTreatment === 'remove' && fences.size > 0) {
    const kept = working.filter((row) => {
      for (const [col, { low, high }] of fences.entries()) {
        const v = row[col];
        if (typeof v === 'number' && Number.isFinite(v) && (v < low || v > high)) {
          return false;
        }
      }
      return true;
    });
    outlierRowsRemoved = working.length - kept.length;
    working = kept;
    if (outlierRowsRemoved > 0) {
      actionsLog.push(`Removed ${outlierRowsRemoved} row(s) containing IQR outliers.`);
    }
  }

  if (actionsLog.length === 0) {
    actionsLog.push('Dataset passed all enabled cleaning checks with no modifications required.');
  }

  const missingAfter = countMissingCells(working, columns);

  return {
    cleanedRecords: working,
    summary: {
      rawRows: rawRecords.length,
      cleanedRows: working.length,
      rawColumns: columns.length,
      cleanedColumns: columns.length,
      duplicatesRemoved,
      invalidRowsRemoved,
      rowsDroppedForMissing,
      missingFilledCount,
      whitespaceNormalizedCount,
      specialCharsCleanedCount,
      caseNormalizedCount,
      outliersDetectedBefore,
      outliersCappedCount,
      outlierRowsRemoved,
      missingBefore,
      missingAfter,
      conversions,
      actionsLog,
    },
  };
}
