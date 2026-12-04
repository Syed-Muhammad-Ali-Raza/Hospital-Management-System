import { ChevronLeft, ChevronRight, Inbox, Loader2 } from 'lucide-react';
import { cx } from '../lib/format';
import { EmptyState } from './ui';

export function DataTable({ columns, rows = [], loading = false, rowKey = 'id', onRowClick, empty, footer }) {
  return (
    <div className="overflow-hidden rounded-[22px] border border-slate-200/80 bg-white shadow-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/60">
              {columns.map((column) => (
                <th key={column.key} className={cx('table-head', column.align === 'right' && 'text-right', column.className)}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-16 text-center">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin text-brand-600" /> Loading records…
                  </span>
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>
                  <EmptyState
                    icon={empty?.icon || Inbox}
                    title={empty?.title || 'No records found'}
                    description={empty?.description || 'Try adjusting your search or filters.'}
                    action={empty?.action}
                  />
                </td>
              </tr>
            ) : rows.map((row, index) => (
              <tr
                key={typeof rowKey === 'function' ? rowKey(row) : row[rowKey] ?? index}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cx(
                  'border-b border-slate-50 transition last:border-0',
                  onRowClick ? 'cursor-pointer hover:bg-brand-50/35' : 'hover:bg-slate-50/50',
                )}
              >
                {columns.map((column) => (
                  <td key={column.key} className={cx('table-cell', column.align === 'right' && 'text-right', column.cellClassName)}>
                    {column.render ? column.render(row) : row[column.key] ?? ' - '}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer ? <div className="border-t border-slate-100 bg-slate-50/40 px-4 py-3">{footer}</div> : null}
    </div>
  );
}

export function Pagination({ pagination, page, onPage }) {
  if (!pagination) return null;
  const { total, totalPages, limit } = pagination;
  if (!total) return null;
  const from = (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);
  return (
    <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
      <p className="text-xs font-semibold text-slate-500">
        Showing <span className="text-slate-800">{from} - {to}</span> of <span className="text-slate-800">{total}</span>
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        {buildPages(page, totalPages).map((item, index) => (
          item === '…' ? (
            <span key={`gap-${index}`} className="px-1 text-xs text-slate-400">…</span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => onPage(item)}
              className={cx(
                'h-8 min-w-8 rounded-lg border px-2 text-xs font-bold transition',
                item === page
                  ? 'border-[#0f1a2e] bg-[#0f1a2e] text-white'
                  : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50',
              )}
            >
              {item}
            </button>
          )
        ))}
        <button
          type="button"
          onClick={() => onPage(page + 1)}
          disabled={page >= totalPages}
          className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 disabled:opacity-40"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function buildPages(page, totalPages) {
  const pages = new Set([1, totalPages, page, page - 1, page + 1]);
  const sorted = [...pages].filter((item) => item >= 1 && item <= totalPages).sort((a, b) => a - b);
  const result = [];
  sorted.forEach((item, index) => {
    if (index > 0 && item - sorted[index - 1] > 1) result.push('…');
    result.push(item);
  });
  return result;
}
