"use client";

import { Paged } from "@/components/pagination";
import { useI18n } from "@/lib/i18n/provider";
import type { StaticMessageKey } from "@/lib/i18n";
import { translateOperationalMessage } from "@/lib/i18n/operational-messages";
import { useEffect, useState } from "react";
import StatusBadge from "@/components/status-badge";
import StatCard from "@/components/stat-card";

interface DiagnosticsData {
  queueCounts: Record<string, number>;
  workerHealth: {
    healthy: boolean;
    ageMs: number | null;
    heartbeat: {
      checkedAt: string;
      hostname?: string;
      pid: number;
      startedAt?: string;
    } | null;
  };
  workerAlerts: Array<{
    level: string;
    message: string;
    jobId?: string;
    commentId?: string;
    createdAt: string;
  }>;
  webhookFailures: Array<{
    id: string;
    object: string | null;
    errorMessage: string | null;
    createdAt: string;
  }>;
  dmFailures: Array<{
    id: string;
    status: string;
    commentId: string;
    commentText: string;
    errorMessage: string | null;
    updatedAt: string;
    automation: { name: string };
  }>;
  tokenRefreshFailures: Array<{
    id: string;
    message: string;
    createdAt: string;
  }>;
  operationalEvents: Array<{
    id: string;
    source: string;
    level: string;
    message: string;
    createdAt: string;
    resolvedAt: string | null;
  }>;
}

// The worker and the webhooks record these in English capitals. Only the
// display is translated; anything unlisted shows as it was recorded.
const SOURCE_LABEL: Record<string, StaticMessageKey> = {
  WORKER: "Sending system",
  WEBHOOK: "Instagram events",
  TOKEN_REFRESH: "Instagram access",
  POLLING: "Comment check",
  SYSTEM: "Core system",
};

const LEVEL_LABEL: Record<string, StaticMessageKey> = {
  ERROR: "Error",
  WARNING: "Warning",
  WARN: "Warning",
  INFO: "Info",
};

function formatDate(value: string, locale: string) {
  return new Date(value).toLocaleString(locale);
}

function EmptyState({ label }: { label: string }) {
  return <p className="py-5 text-center text-sm text-muted">{label}</p>;
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="panel p-5 sm:p-6">
      <h2 className="panel-title">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function DiagnosticsPage() {
  const { t, label, locale } = useI18n();
  const [data, setData] = useState<DiagnosticsData | null>(null);
  const [loading, setLoading] = useState(true);

  async function refreshDiagnostics() {
    setLoading(true);
    const response = await fetch("/api/admin/diagnostics");
    const payload = await response.json();
    if (payload.success) {
      setData(payload.data);
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;

    async function loadInitialDiagnostics() {
      const response = await fetch("/api/admin/diagnostics");
      const payload = await response.json();
      if (active && payload.success) {
        setData(payload.data);
      }
      if (active) {
        setLoading(false);
      }
    }

    void loadInitialDiagnostics();

    return () => {
      active = false;
    };
  }, []);

  if (loading && !data) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="loading-block h-[104px] rounded-[10px] bg-stone" />
        <div className="loading-block h-64 rounded-[10px] bg-stone" />
      </div>
    );
  }

  const workerAgeSeconds =
    data?.workerHealth.ageMs == null
      ? null
      : Math.round(data.workerHealth.ageMs / 1000);

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void refreshDiagnostics()}
          disabled={loading}
          className="btn btn-secondary"
        >
          {t("Refresh")}
        </button>
      </div>

      <div className="mosaic grid-cols-2 md:grid-cols-5">
        <div className="col-span-2 flex min-h-[104px] flex-col px-4 py-4 sm:px-5 md:col-span-1">
          <p className="text-[13px] font-medium text-muted">
            {t("Sending system health")}
          </p>
          <p className="mt-auto flex items-center gap-2 pt-3 text-xl font-semibold text-foreground">
            <span
              aria-hidden
              className={`h-2 w-2 rounded-[2px] ${data?.workerHealth.healthy ? "bg-success" : "bg-warning"}`}
            />
            {data?.workerHealth.healthy ? t("Healthy") : t("Needs attention")}
          </p>
          <p className="mt-2 text-xs text-muted">
            {workerAgeSeconds == null
              ? t("No heartbeat found")
              : t("Last heartbeat {seconds}s ago", { seconds: workerAgeSeconds })}
          </p>
        </div>
        {["waiting", "active", "delayed", "failed"].map((key) => (
          <StatCard
            key={key}
            label={`${t("Queue")}: ${label(key).toLowerCase()}`}
            value={data?.queueCounts[key] ?? 0}
            tone={key === "failed" ? "red" : "plain"}
          />
        ))}
      </div>

      <Section title={t("Recent sending alerts")}>
        {data?.workerAlerts.length ? (
          <div className="space-y-3">
            {data.workerAlerts.map((alert) => (
              <div
                key={`${alert.createdAt}-${alert.jobId ?? alert.message}`}
                className="rounded-lg border border-border p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <p className="min-w-0 flex-1 break-words text-sm font-semibold text-foreground">
                    {alert.message}
                  </p>
                  <span className="tag shrink-0 bg-error/10 font-semibold text-error">
                    {LEVEL_LABEL[alert.level.toUpperCase()] ? t(LEVEL_LABEL[alert.level.toUpperCase()]) : alert.level.toLowerCase()}
                  </span>
                </div>
                <p className="mt-2 text-xs text-muted">
                  {formatDate(alert.createdAt, locale)}
                  {alert.commentId ? ` · ${alert.commentId}` : ""}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState label={t("No alerts recorded.")} />
        )}
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={t("Campaign DM failures and skips")}>
          {data?.dmFailures.length ? (
            <Paged items={data.dmFailures} storageKey="diagnostics-dmFailures" defaultSize={10} pagerClassName="pt-3">
            {(rows) => (
            <div className="space-y-3">
              {rows.map((item) => (
                <div key={item.id} className="border-b border-border pb-3 last:border-0">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                    <p className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
                      {item.automation.name}
                    </p>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1 truncate text-xs text-muted">
                    {item.commentText}
                  </p>
                  {item.errorMessage && (
                    <p className="mt-1 text-xs text-error">{item.errorMessage}</p>
                  )}
                </div>
              ))}
            </div>
            )}
            </Paged>
          ) : (
            <EmptyState label={t("No DM failures or skips.")} />
          )}
        </Section>

        <Section title={t("Failures receiving events")}>
          {data?.webhookFailures.length ? (
            <Paged items={data.webhookFailures} storageKey="diagnostics-webhookFailures" defaultSize={10} pagerClassName="pt-3">
            {(rows) => (
            <div className="space-y-3">
              {rows.map((event) => (
                <div key={event.id} className="border-b border-border pb-3 last:border-0">
                  <p className="text-sm font-semibold text-foreground">
                    {event.object ?? t("Instagram event")}
                  </p>
                  <p className="mt-1 text-xs text-error">
                    {event.errorMessage ?? t("Unknown error")}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {formatDate(event.createdAt, locale)}
                  </p>
                </div>
              ))}
            </div>
            )}
            </Paged>
          ) : (
            <EmptyState label={t("All events arrived.")} />
          )}
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={t("Failures renewing Instagram access")}>
          {data?.tokenRefreshFailures.length ? (
            <Paged items={data.tokenRefreshFailures} storageKey="diagnostics-tokenRefreshFailures" defaultSize={10} pagerClassName="pt-3">
            {(rows) => (
            <div className="space-y-3">
              {rows.map((event) => (
                <div key={event.id} className="border-b border-border pb-3 last:border-0">
                  <p className="text-sm font-semibold text-foreground">
                    {translateOperationalMessage(event.message, t)}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {formatDate(event.createdAt, locale)}
                  </p>
                </div>
              ))}
            </div>
            )}
            </Paged>
          ) : (
            <EmptyState label={t("No failures.")} />
          )}
        </Section>

      </div>

      <Section title={t("System history")}>
        {data?.operationalEvents.length ? (
          <Paged items={data.operationalEvents} storageKey="diagnostics-operationalEvents" defaultSize={10} pagerClassName="pt-3">
          {(rows) => (
          <div className="space-y-3">
            {rows.map((event) => (
              <div key={event.id} className="grid gap-2 border-b border-border pb-3 last:border-0 sm:grid-cols-[140px_1fr_auto]">
                <p className="text-xs font-semibold text-muted">
                  {SOURCE_LABEL[event.source.toUpperCase()] ? t(SOURCE_LABEL[event.source.toUpperCase()]) : event.source.toLowerCase()}
                </p>
                <p className="text-sm text-foreground">{translateOperationalMessage(event.message, t)}</p>
                <p className="text-xs text-muted">{formatDate(event.createdAt, locale)}</p>
              </div>
            ))}
          </div>
          )}
          </Paged>
        ) : (
          <EmptyState label={t("No operational events recorded.")} />
        )}
      </Section>
    </div>
  );
}
