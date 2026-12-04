"use client";

/** The people of one account the AI never writes to: family, friends, staff. */

import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";

interface Person {
  id: string;
  igUserId: string;
  username: string | null;
}

export function SdrBlocked({ accountId, canManage }: { accountId: string; canManage: boolean }) {
  const { t } = useI18n();
  const [blocked, setBlocked] = useState<Person[] | null>(null);
  const [matches, setMatches] = useState<Person[]>([]);
  const [query, setQuery] = useState("");

  const load = useCallback(
    async (search: string) => {
      const res = await fetch(`/api/sdr/blocked?accountId=${encodeURIComponent(accountId)}&query=${encodeURIComponent(search)}`);
      const payload = await res.json();
      if (!payload.success) return;
      setBlocked(payload.data.blocked);
      setMatches(payload.data.matches);
    },
    [accountId],
  );

  useEffect(() => {
    // Searches as the person types, a moment after they stop.
    const timer = setTimeout(() => void load(query), query ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, query]);

  async function set(person: Person, value: boolean) {
    await fetch("/api/sdr/blocked", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contactIds: [person.id], blocked: value }),
    });
    if (value) setQuery("");
    await load(value ? "" : query);
  }

  const name = (person: Person) => (person.username ? `@${person.username}` : person.igUserId);

  return (
    <section className="panel p-5 sm:p-6">
      <h2 className="text-base font-semibold tracking-tight">{t("People the AI does not talk to")}</h2>
      <p className="mt-1 text-xs text-muted">
        {t("Family, friends, staff. The SDR never answers or writes to them. Campaigns that answer a keyword still do.")}
      </p>

      {canManage && (
        <div className="relative mt-4">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Search by @username to add")}
            className="w-full border border-border bg-surface px-3 py-2 text-sm"
          />
          {query.trim().length >= 2 && (
            <ul className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-border bg-surface shadow-[0_12px_32px_rgba(28,27,26,0.12)]">
              {matches.length === 0 ? (
                <li className="px-3 py-2.5 text-xs text-muted">
                  {t("Nobody found. Only people who already commented or wrote to this account show up.")}
                </li>
              ) : (
                matches.map((person) => (
                  <li key={person.id}>
                    <button
                      type="button"
                      onClick={() => void set(person, true)}
                      className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-surface-hover"
                    >
                      {name(person)}
                      <span className="text-xs font-medium text-ai">{t("Add")}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      )}

      {blocked === null ? (
        <div className="loading-block mt-5 h-20" />
      ) : blocked.length === 0 ? (
        <p className="mt-5 rounded-xl border border-dashed border-border px-5 py-8 text-center text-sm text-muted">
          {t("Nobody on the list. The SDR talks to everyone.")}
        </p>
      ) : (
        <ul className="mt-5 divide-y divide-border rounded-xl border border-border">
          {blocked.map((person) => (
            <li key={person.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <span className="truncate font-medium">{name(person)}</span>
              {canManage && (
                <button type="button" onClick={() => void set(person, false)} className="shrink-0 text-xs text-muted hover:text-foreground">
                  {t("Remove")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
