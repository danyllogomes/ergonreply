"use client";

/**
 * DM Logs Page
 *
 * Every delivery, filterable by state and account, one page at a time.
 */

import { useI18n } from "@/lib/i18n/provider";
import { useEffect, useState, useCallback } from "react";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import StatusBadge from "@/components/status-badge";
import Select from "@/components/ui/select";
import { FailureExplainer } from "@/components/ai-panels";
import { Pager, usePageSize } from "@/components/pagination";

interface DmLog {
  id: string;
  commenterId: string;
  commenterName: string | null;
  commentText: string;
  status: string;
  errorMessage: string | null;
  createdAt: string;
  automation: { name: string; keywords: string[] };
  instagramAccount: { username: string };
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const STATUS_FILTERS = [
  "ALL",
  "SENT",
  "FAILED",
  "PENDING",
  "SKIPPED_RATE_LIMIT",
  "SKIPPED_PLAN_LIMIT",
  "SKIPPED_DEDUP",
];

export default function LogsPage() {
  const { t, label, locale } = useI18n();
  const [logs, setLogs] = useState<DmLog[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize("logs", 25);

  const fetchLogs = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(pageSize) });
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (selectedAccountId !== "all") {
        params.set("instagramAccountId", selectedAccountId);
      }

      const res = await fetch(`/api/logs?${params}`);
      const data = await res.json();
      if (data.success) {
        setLogs(data.data.logs);
        setPagination(data.data.pagination);
      }
    } catch (err) {
      console.error("Failed to fetch logs:", err);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, statusFilter, selectedAccountId]);

  useEffect(() => {
    fetch("/api/dashboard/stats")
      .then((res) => res.json())
      .then((payload) => {
        if (payload.success) setAccounts(payload.data.instagramAccounts ?? []);
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchLogs();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchLogs]);

  function handleFilterChange(status: string) {
    setLoading(true);
    setStatusFilter(status);
    setPage(1);
  }

  function handleAccountChange(accountId: string) {
    setLoading(true);
    setSelectedAccountId(accountId);
    setPage(1);
  }

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        {/* Phones: one Select instead of seven chips across three rows. */}
        <div className="flex flex-col gap-1.5 md:hidden">
          <label htmlFor="logs-status" className="field-label">{t("Status")}</label>
          <Select
            id="logs-status"
            value={statusFilter}
            onChange={handleFilterChange}
            options={STATUS_FILTERS.map((status) => ({ value: status, label: label(status) }))}
            className="w-full"
          />
        </div>
        <div role="group" aria-label={t("Status")} className="hidden flex-wrap gap-1.5 md:flex">
          {STATUS_FILTERS.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => handleFilterChange(status)}
              aria-pressed={statusFilter === status}
              className={`h-8 rounded-md border px-3 text-[13px] font-medium ${
                statusFilter === status
                  ? "border-foreground bg-foreground text-background"
                  : "border-border-hover bg-surface text-muted hover:border-foreground hover:text-foreground"
              }`}
            >
              {label(status)}
            </button>
          ))}
        </div>
        {accounts.length > 1 && (
          <AccountSelect
            accounts={accounts}
            value={selectedAccountId}
            onChange={handleAccountChange}
          />
        )}
      </div>

      {/* Table */}
      <div className="panel overflow-hidden">
        {/* Phones get a stacked list so the status stays in view; the
            six-column table starts at xl, where it fits without scrolling. */}
        <ul className="divide-y divide-border xl:hidden">
          {loading &&
            [...Array(5)].map((_, i) => (
              <li key={i} className="px-4 py-4">
                <div className="loading-block h-4 rounded bg-stone" />
              </li>
            ))}
          {!loading && logs.length === 0 && (
            <li className="px-4 py-14 text-center text-sm">
              <p className="font-medium text-foreground">{t("No DMs logged yet")}</p>
              <p className="mt-1 text-muted">{t("When someone comments a campaign's keyword, the DM sent shows up here.")}</p>
            </li>
          )}
          {!loading &&
            logs.map((log) => (
              <li key={log.id} className="px-4 py-3.5 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0 truncate font-medium text-foreground">
                    @{log.commenterName ?? log.commenterId.slice(0, 8)}
                  </span>
                  <StatusBadge status={log.status} />
                </div>
                <p className="mt-1 truncate text-muted">{log.commentText}</p>
                <p className="mt-1 truncate text-xs text-muted">
                  {log.automation.name} · @{log.instagramAccount.username} ·{" "}
                  {new Date(log.createdAt).toLocaleString(locale, {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
                {log.status === "FAILED" && log.errorMessage && (
                  <FailureExplainer logId={log.id} />
                )}
              </li>
            ))}
        </ul>
        <div className="hidden overflow-x-auto xl:block">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                <th className="px-4 py-3 text-xs font-medium text-muted sm:px-6">{t("Commenter")}</th>
                <th className="px-4 py-3 text-xs font-medium text-muted sm:px-6">{t("Comment")}</th>
                <th className="px-4 py-3 text-xs font-medium text-muted sm:px-6">{t("Campaign")}</th>
                <th className="px-4 py-3 text-xs font-medium text-muted sm:px-6">{t("Account")}</th>
                <th className="px-4 py-3 text-xs font-medium text-muted sm:px-6">{t("Status")}</th>
                <th className="px-4 py-3 text-xs font-medium text-muted sm:px-6">{t("Time")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && (
                <>
                  {[...Array(5)].map((_, i) => (
                    <tr key={i}>
                      <td colSpan={6} className="px-4 py-4 sm:px-6">
                        <div className="loading-block h-4 rounded bg-stone" />
                      </td>
                    </tr>
                  ))}
                </>
              )}
              {!loading && logs.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-14 text-center sm:px-6">
                    <p className="font-medium text-foreground">{t("No DMs logged yet")}</p>
                    <p className="mt-1 text-muted">{t("When someone comments a campaign's keyword, the DM sent shows up here.")}</p>
                  </td>
                </tr>
              )}
              {!loading &&
                logs.map((log) => (
                  <tr key={log.id} className="align-top hover:bg-surface-hover/60">
                    <td className="px-4 py-4 sm:px-6">
                      <span className="font-medium text-foreground">
                        @{log.commenterName ?? log.commenterId.slice(0, 8)}
                      </span>
                    </td>
                    <td className="px-4 py-4 max-w-[200px] sm:px-6">
                      <span className="text-muted truncate block">{log.commentText}</span>
                    </td>
                    <td className="px-4 py-4 sm:px-6">
                      <span className="text-muted">{log.automation.name}</span>
                    </td>
                    <td className="px-4 py-4 sm:px-6">
                      <span className="text-muted">@{log.instagramAccount.username}</span>
                    </td>
                    <td className="px-4 py-4 sm:px-6">
                      <StatusBadge status={log.status} />
                      {log.status === "FAILED" && log.errorMessage && (
                        <FailureExplainer logId={log.id} />
                      )}
                    </td>
                    <td className="px-4 py-4 text-muted whitespace-nowrap sm:px-6">
                      {new Date(log.createdAt).toLocaleString(locale, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {pagination && (
          <Pager
            page={pagination.page}
            pageSize={pageSize}
            total={pagination.total}
            className="border-t border-border px-4 py-3 sm:px-6"
            onPage={(next) => {
              setLoading(true);
              setPage(next);
            }}
            onPageSize={(size) => {
              setLoading(true);
              setPageSize(size);
              setPage(1);
            }}
          />
        )}
      </div>
    </div>
  );
}
