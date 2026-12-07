"use client";

/**
 * Import Campaigns Page
 *
 * Paste a CSV of everything except the post. Each row is queued and opened in
 * the campaign builder prefilled and editable, one at a time, so you review
 * each campaign and pick its reel before saving.
 */

import { useI18n } from "@/lib/i18n/provider";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AccountSelect, { type AccountOption } from "@/components/account-select";
import { parseCsv } from "@/lib/utils/csv";
import { IMPORT_QUEUE_KEY, IMPORT_ACCOUNT_KEY } from "@/lib/import-queue";

const SAMPLE = `keywords,dm_message,public_reply,tracked_url,opening_dm,opening_dm_button
"yc","here it is: {link}","sent. check dms","https://events.ycombinator.com/startup-school-2026","hey! click below for the referral","send link"
"LINK,SHOP","grab it here: {link}","dmed u",,,`;

export default function ImportCampaignsPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [csv, setCsv] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/dashboard/stats")
      .then((res) => res.json())
      .then((payload) => {
        if (payload.success) {
          const next = payload.data.instagramAccounts ?? [];
          setAccounts(next);
          setSelectedAccountId(next[0]?.id ?? "");
        }
      })
      .catch(() => setAccounts([]));
  }, []);

  function startImport() {
    setError(null);
    const parsed = parseCsv(csv);
    if (parsed.length === 0) {
      setError(t("Paste a CSV with a header row and at least one campaign."));
      return;
    }

    const rows = [];
    for (let i = 0; i < parsed.length; i++) {
      const r = parsed[i];
      const keywords = (r.keywords ?? "")
        .split(/[,;]/)
        .map((k) => k.trim())
        .filter(Boolean)
        .slice(0, 10);
      const dmMessage = (r.dm_message ?? r.message ?? "").trim();
      if (keywords.length === 0 || !dmMessage) {
        setError(t("Row {row} is missing keywords or a message.", { row: i + 1 }));
        return;
      }
      rows.push({
        name: (r.name ?? "").trim(),
        keywords,
        dmMessage,
        publicReply: (r.public_reply ?? "").trim(),
        trackedUrl: (r.tracked_url ?? "").trim(),
        openingDmMessage: (r.opening_dm ?? "").trim(),
        openingDmButtonLabel: (r.opening_dm_button ?? "").trim(),
      });
    }

    try {
      window.localStorage.setItem(IMPORT_QUEUE_KEY, JSON.stringify(rows));
      if (selectedAccountId) {
        window.localStorage.setItem(IMPORT_ACCOUNT_KEY, selectedAccountId);
      }
    } catch {
      setError(t("Could not stage the import in this browser."));
      return;
    }
    router.push("/campaigns/new");
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <p className="text-sm leading-relaxed text-muted">
          {t("Paste a CSV with one row per campaign. Each row opens in the builder prefilled and editable, so you can review it and pick the reel before saving. Required columns are")}{" "}
          <code className="rounded bg-stone px-1 py-px font-mono text-[12px] text-foreground">keywords</code> {t("and")}{" "}
          <code className="rounded bg-stone px-1 py-px font-mono text-[12px] text-foreground">dm_message</code>{t(". Optional:")}{" "}
          <code className="rounded bg-stone px-1 py-px font-mono text-[12px] text-foreground">name</code>,{" "}
          <code className="rounded bg-stone px-1 py-px font-mono text-[12px] text-foreground">public_reply</code>,{" "}
          <code className="rounded bg-stone px-1 py-px font-mono text-[12px] text-foreground">tracked_url</code>,{" "}
          <code className="rounded bg-stone px-1 py-px font-mono text-[12px] text-foreground">opening_dm</code>,{" "}
          <code className="rounded bg-stone px-1 py-px font-mono text-[12px] text-foreground">opening_dm_button</code>{t(". Keywords go in one cell, separated by commas. Use")}{" "}
          <code className="rounded bg-stone px-1 py-px font-mono text-[12px] text-foreground">{"{link}"}</code> {t("in the message to insert the tracked link.")}
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-[10px] border border-error/30 bg-error/10 p-4 text-sm text-error">
          <svg viewBox="0 0 16 16" aria-hidden className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round"><circle cx="8" cy="8" r="6.25" /><path d="M8 4.75v3.75M8 11.25v.01" /></svg>
          {error}
        </div>
      )}

      {accounts.length > 1 && (
        <div>
          <AccountSelect
            accounts={accounts}
            value={selectedAccountId}
            onChange={setSelectedAccountId}
            includeAll={false}
            label={t("Instagram account")}
          />
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="import-csv" className="field-label">CSV</label>
        <textarea
          id="import-csv"
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          placeholder={SAMPLE}
          rows={10}
          className="ui-field w-full resize-y px-3.5 py-3 font-mono text-sm"
        />
        <button
          type="button"
          onClick={() => setCsv(SAMPLE)}
          className="text-sm font-medium text-accent underline-offset-4 hover:underline"
        >
          {t("Fill with a sample")}
        </button>
      </div>

      <div className="flex items-center gap-3">
        <button type="button" onClick={startImport} className="btn btn-primary h-10">
          {t("Review and import")}
        </button>
        <button type="button" onClick={() => router.push("/campaigns")} className="btn btn-secondary h-10">
          {t("Cancel")}
        </button>
      </div>
    </div>
  );
}
