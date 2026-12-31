import * as XLSX from 'xlsx';
import type { DataRecord, ScrapeResult } from '../types';

const ALLOWED_EXTENSIONS = new Set(['.csv', '.xlsx', '.xls', '.tsv']);
const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_ROWS = 5000;
const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function getExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx).toLowerCase() : '';
}

function sanitizeColumnName(raw: unknown, idx: number, used: Set<string>): string {
  let name = String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F-\u009F\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!name) name = `column_${idx + 1}`;
  if (BLOCKED_KEYS.has(name.toLowerCase())) name = `col_${name}`;

  let candidate = name;
  let suffix = 2;
  while (used.has(candidate.toLowerCase())) {
    candidate = `${name}_${suffix}`;
    suffix += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function normalizeCellValue(val: unknown): string | number | boolean | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'boolean') return val;
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return null;
    return val.toISOString().slice(0, 10);
  }
  const str = String(val).trim();
  return str === '' ? null : str;
}

export async function parseUploadedDataset(
  file: File,
  preferredSheet?: string
): Promise<ScrapeResult> {
  const startedAt = performance.now();
  const ext = getExtension(file.name);

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(
      `Unsupported file format "${ext || 'unknown'}". Please upload a CSV (.csv), TSV (.tsv), or Excel (.xlsx, .xls) file.`
    );
  }

  if (file.size === 0) {
    throw new Error('The selected file is empty.');
  }

  if (file.size > MAX_FILE_BYTES) {
    throw new Error('File exceeds the 15 MB browser analysis limit. Please upload a smaller file.');
  }

  const buffer = await file.arrayBuffer();
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  } catch {
    throw new Error('Could not read the uploaded file. Please confirm it is a valid CSV or Excel workbook.');
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('No worksheets or data tables were found in this file.');
  }

  const chosenSheet =
    preferredSheet && workbook.SheetNames.includes(preferredSheet)
      ? preferredSheet
      : workbook.SheetNames[0];

  const worksheet = workbook.Sheets[chosenSheet];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: null,
    blankrows: false,
  });

  if (matrix.length < 2) {
    throw new Error(
      `Sheet "${chosenSheet}" does not contain enough rows (expected a header row plus at least 1 data row).`
    );
  }

  const rawHeaders = matrix[0] ?? [];
  const usedNames = new Set<string>();
  const colCount = Math.max(
    rawHeaders.length,
    ...matrix.slice(1, 30).map((row) => (Array.isArray(row) ? row.length : 0))
  );

  const columns: string[] = [];
  for (let i = 0; i < colCount; i += 1) {
    columns.push(sanitizeColumnName(rawHeaders[i], i, usedNames));
  }

  const dataRows = matrix.slice(1);
  const notes: string[] = [];
  let effectiveRows = dataRows;
  if (dataRows.length > MAX_ROWS) {
    effectiveRows = dataRows.slice(0, MAX_ROWS);
    notes.push(
      `Loaded the first ${MAX_ROWS.toLocaleString()} of ${dataRows.length.toLocaleString()} rows for responsive interactive analysis.`
    );
  }

  const records: DataRecord[] = [];
  for (const rowArr of effectiveRows) {
    if (!Array.isArray(rowArr)) continue;
    const record: DataRecord = {};
    let hasValue = false;
    for (let i = 0; i < columns.length; i += 1) {
      const cell = normalizeCellValue(rowArr[i]);
      if (cell !== null) hasValue = true;
      record[columns[i]] = cell;
    }
    if (hasValue) records.push(record);
  }

  if (records.length === 0) {
    throw new Error('No non-empty data rows were found after parsing the file.');
  }

  const baseTitle = file.name.replace(/\.[^.]+$/, '');

  return {
    meta: {
      url: `file://${file.name}`,
      finalUrl: `file://${file.name}`,
      pageTitle: baseTitle,
      pageDescription: `Uploaded ${ext.replace('.', '').toUpperCase()} dataset (${chosenSheet})`,
      sourceKind: 'upload',
      fileName: file.name,
      fileSizeBytes: file.size,
      sheetName: chosenSheet,
      availableSheets: workbook.SheetNames,
      httpStatus: 200,
      fetchDurationMs: Math.round(performance.now() - startedAt),
      strategy: 'upload',
      strategyLabel: `Uploaded ${ext.replace('.', '').toUpperCase()} · Sheet "${chosenSheet}"`,
      pagesFetched: 1,
      robotsAllowed: true,
      robotsSummary: 'Local uploaded dataset',
      totalRecords: records.length,
      columns,
      scrapedAt: new Date().toISOString(),
      notes,
    },
    records,
  };
}
