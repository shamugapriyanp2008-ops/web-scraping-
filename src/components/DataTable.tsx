import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, ExternalLink, Search } from 'lucide-react';
import type { DataRecord } from '../types';

interface DataTableProps {
  records: DataRecord[];
  columns: string[];
  title?: string;
  subtitle?: string;
  maxHeightClass?: string;
  pageSize?: number;
}

function isSafeHttpUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  try {
    const u = new URL(val);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function DataTable({
  records,
  columns,
  title,
  subtitle,
  maxHeightClass = 'max-h-[520px]',
  pageSize = 15,
}: DataTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return records;
    return records.filter((row) =>
      columns.some((col) => {
        const val = row[col];
        return val !== null && val !== undefined && String(val).toLowerCase().includes(q);
      })
    );
  }, [records, columns, searchQuery]);

  const sorted = useMemo(() => {
    if (!sortCol) return filtered;
    const copy = [...filtered];
    copy.sort((a, b) => {
      const va = a[sortCol];
      const vb = b[sortCol];
      const aEmpty = va === null || va === undefined || va === '';
      const bEmpty = vb === null || vb === undefined || vb === '';
      if (aEmpty && bEmpty) return 0;
      if (aEmpty) return 1;
      if (bEmpty) return -1;
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortDir === 'asc' ? va - vb : vb - va;
      }
      const sa = String(va).toLowerCase();
      const sb = String(vb).toLowerCase();
      return sortDir === 'asc' ? sa.localeCompare(sb) : sb.localeCompare(sa);
    });
    return copy;
  }, [filtered, sortCol, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const sliceStart = (currentPage - 1) * pageSize;
  const visibleRows = sorted.slice(sliceStart, sliceStart + pageSize);

  const numericCols = useMemo(() => {
    const set = new Set<string>();
    for (const col of columns) {
      let numCount = 0;
      let nonNull = 0;
      for (const r of records.slice(0, 40)) {
        const v = r[col];
        if (v !== null && v !== undefined && v !== '') {
          nonNull += 1;
          if (typeof v === 'number') numCount += 1;
        }
      }
      if (nonNull > 0 && numCount / nonNull >= 0.7) set.add(col);
    }
    return set;
  }, [columns, records]);

  function handleSort(col: string) {
    if (sortCol === col) {
      if (sortDir === 'asc') setSortDir('desc');
      else {
        setSortCol(null);
        setSortDir('asc');
      }
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
    setPage(1);
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 border-b border-slate-200">
        <div className="min-w-0">
          {title && <h3 className="text-sm font-semibold text-slate-900 truncate">{title}</h3>}
          {subtitle && (
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {subtitle}
              {searchQuery && ` · ${filtered.length} matching`}
            </p>
          )}
        </div>
        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Filter rows..."
            aria-label="Filter table rows"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition-colors"
          />
        </div>
      </div>

      <div className={`overflow-x-auto overflow-y-auto ${maxHeightClass}`}>
        <table className="w-full border-collapse text-left">
          <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200">
            <tr>
              <th className="py-2.5 px-3 text-xs font-medium text-slate-500 w-10 text-right tabular-nums select-none">
                #
              </th>
              {columns.map((col) => {
                const isNum = numericCols.has(col);
                const isSorted = sortCol === col;
                return (
                  <th
                    key={col}
                    className={`py-2.5 px-3 text-xs font-semibold text-slate-700 whitespace-nowrap select-none ${
                      isNum ? 'text-right' : 'text-left'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(col)}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 focus:outline-none focus-visible:underline whitespace-nowrap ${
                        isNum ? 'flex-row-reverse' : ''
                      }`}
                    >
                      <span>{col.replace(/_/g, ' ')}</span>
                      {isSorted ? (
                        sortDir === 'asc' ? (
                          <ArrowUp className="w-3 h-3 text-blue-700" />
                        ) : (
                          <ArrowDown className="w-3 h-3 text-blue-700" />
                        )
                      ) : (
                        <ArrowUpDown className="w-3 h-3 text-slate-300" />
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 1} className="py-10 px-4 text-center text-slate-500">
                  No rows match your current filter.
                </td>
              </tr>
            ) : (
              visibleRows.map((row, rowIdx) => (
                <tr key={sliceStart + rowIdx} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 px-3 text-right text-slate-400 font-mono tabular-nums whitespace-nowrap">
                    {sliceStart + rowIdx + 1}
                  </td>
                  {columns.map((col) => {
                    const val = row[col];
                    const isNum = numericCols.has(col);
                    const empty = val === null || val === undefined || val === '';

                    if (empty) {
                      return (
                        <td
                          key={col}
                          className={`py-2.5 px-3 text-slate-300 font-mono ${isNum ? 'text-right' : ''}`}
                        >
                          —
                        </td>
                      );
                    }

                    if (isSafeHttpUrl(val)) {
                      return (
                        <td key={col} className="py-2.5 px-3 whitespace-nowrap max-w-[200px]">
                          <a
                            href={val}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-900 hover:underline max-w-full"
                          >
                            <span className="truncate">{val.replace(/^https?:\/\/(www\.)?/, '')}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        </td>
                      );
                    }

                    if (typeof val === 'number') {
                      return (
                        <td
                          key={col}
                          className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap"
                        >
                          {Number.isInteger(val) ? val.toLocaleString() : val.toLocaleString(undefined, { maximumFractionDigits: 3 })}
                        </td>
                      );
                    }

                    const text = String(val);
                    return (
                      <td
                        key={col}
                        title={text.length > 80 ? text : undefined}
                        className="py-2.5 px-3 text-slate-700 max-w-[320px] truncate"
                      >
                        {text}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {sorted.length > pageSize && (
        <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-200 bg-slate-50/50 text-xs text-slate-600">
          <span className="tabular-nums">
            Showing {sliceStart + 1}–{Math.min(sliceStart + pageSize, sorted.length)} of {sorted.length} rows
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <span className="px-2 tabular-nums text-slate-700">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
