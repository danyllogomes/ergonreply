"use client";

import { useI18n } from "@/lib/i18n/provider";
import { useEffect, useId, useRef } from "react";
import { onCurrentAccountChange, readCurrentAccount, setCurrentAccount } from "@/lib/current-account";


export interface AccountOption {
  id: string;
  username: string;
  instagramId: string;
  name?: string | null;
}

interface AccountSelectProps {
  accounts: AccountOption[];
  value: string;
  onChange: (value: string) => void;
  includeAll?: boolean;
  label?: string;
}

export default function AccountSelect({
  accounts,
  value,
  onChange,
  includeAll = true,
  label,
}: AccountSelectProps) {
  const { t } = useI18n();
  const self = useId();
  // Follow the account picked in the header (or on another screen).
  const latest = useRef({ value, onChange, accounts });
  useEffect(() => {
    latest.current = { value, onChange, accounts };
  });
  useEffect(() => {
    const follow = (id: string | null) => {
      const { value: current, onChange: change, accounts: list } = latest.current;
      if (id && id !== current && list.some((account) => account.id === id)) change(id);
    };
    follow(readCurrentAccount());
    return onCurrentAccountChange((id, source) => {
      if (source !== self) follow(id);
    });
  }, [self, accounts.length]);
  return (
    <label className="flex flex-col gap-2 text-sm">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted">
        {label ?? t("Instagram account")}
      </span>
      <select
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setCurrentAccount(event.target.value, self);
        }}
        className="min-w-52 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-accent/40"
      >
        {includeAll && <option value="all">{t("All accounts")}</option>}
        {accounts.map((account) => (
          <option key={account.id} value={account.id}>
            @{account.username}
          </option>
        ))}
      </select>
    </label>
  );
}

