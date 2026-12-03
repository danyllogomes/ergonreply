"use client";

/**
 * Pagination for every list in the product: the person picks how many rows a
 * page holds, and the choice is remembered per list on this device.
 */

import { useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n/provider";

export const PAGE_SIZES = [10, 25, 50, 100];

/** The page size a person chose for one list, kept in this browser. */
export function usePageSize(storageKey: string, fallback: number, sizes: number[] = PAGE_SIZES) {
  const [size, setSize] = useState(() => {
    if (typeof window === "undefined") return fallback;
    const stored = Number(window.localStorage.getItem(`page-size:${storageKey}`));
    return sizes.includes(stored) ? stored : fallback;
  });
  function choose(next: number) {
    setSize(next);
    try {
      window.localStorage.setItem(`page-size:${storageKey}`, String(next));
    } catch {
      // Private mode: the choice simply lasts for this visit.
    }
  }
  return [size, choose] as const;
}

/** The pages worth showing as buttons: first, last and the ones around here. */
function pageWindow(page: number, pages: number): Array<number | "gap"> {
  if (pages <= 7) return Array.from({ length: pages }, (_, index) => index + 1);
  const shown = new Set([1, pages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((value) => shown.add(value));
  if (page >= pages - 2) [pages - 3, pages - 2, pages - 1].forEach((value) => shown.add(value));
  const list = [...shown].filter((value) => value >= 1 && value <= pages).sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  list.forEach((value, index) => {
    if (index > 0 && value - list[index - 1] > 1) out.push("gap");
    out.push(value);
  });
  return out;
}

export function Pager({
  page,
  pageSize,
  total,
  onPage,
  onPageSize,
  sizes = PAGE_SIZES,
  compact = false,
  className = "",
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
  sizes?: number[];
  /** For narrow columns: arrows and a counter instead of numbered pages. */
  compact?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  // A list that fits the smallest page needs no controls at all.
  if (total <= sizes[0]) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  const step =
    "grid h-8 min-w-8 place-items-center rounded-lg border border-border px-2 text-xs font-medium text-muted hover:border-border-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-30";

  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted ${className}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {!compact && <span>{t("Showing {start}–{end} of {total}", { start, end, total })}</span>}
        <label className="inline-flex items-center gap-2">
          {t("Per page")}
          <select
            value={pageSize}
            onChange={(event) => onPageSize(Number(event.target.value))}
            className="border border-border bg-surface px-2 py-1 text-xs text-foreground"
          >
            {sizes.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </div>
      <nav className="flex items-center gap-1.5" aria-label={t("Pages")}>
        <button type="button" className={step} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t("Previous")}>
          {compact ? "‹" : t("Previous")}
        </button>
        {compact ? (
          <span className="figure px-1">
            {page} / {pages}
          </span>
        ) : (
          pageWindow(page, pages).map((item, index) =>
            item === "gap" ? (
              <span key={`gap-${index}`} className="px-0.5">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => onPage(item)}
                aria-current={item === page ? "page" : undefined}
                className={
                  item === page
                    ? "figure grid h-8 min-w-8 place-items-center rounded-lg bg-foreground px-2 text-xs font-semibold text-background"
                    : `figure ${step}`
                }
              >
                {item}
              </button>
            ),
          )
        )}
        <button type="button" className={step} disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t("Next")}>
          {compact ? "›" : t("Next")}
        </button>
      </nav>
    </div>
  );
}

/**
 * Split a list already in memory into pages. `children` renders one page;
 * the controls follow it. Changing `resetKey` (a filter, a search) goes back
 * to the first page.
 */
export function Paged<T>({
  items,
  storageKey,
  defaultSize = 25,
  sizes = PAGE_SIZES,
  resetKey = "",
  compact = false,
  pagerClassName = "",
  children,
}: {
  items: T[];
  storageKey: string;
  defaultSize?: number;
  sizes?: number[];
  resetKey?: string;
  compact?: boolean;
  pagerClassName?: string;
  children: (pageItems: T[]) => ReactNode;
}) {
  const [pageSize, setPageSize] = usePageSize(storageKey, defaultSize, sizes);
  const [at, setAt] = useState({ page: 1, key: resetKey });
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(at.key === resetKey ? at.page : 1, pages);
  const pageItems = items.slice((page - 1) * pageSize, page * pageSize);

  return (
    <>
      {children(pageItems)}
      <Pager
        page={page}
        pageSize={pageSize}
        total={items.length}
        sizes={sizes}
        compact={compact}
        className={pagerClassName}
        onPage={(next) => setAt({ page: next, key: resetKey })}
        onPageSize={(size) => {
          setPageSize(size);
          setAt({ page: 1, key: resetKey });
        }}
      />
    </>
  );
}
