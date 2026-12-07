"use client";

import { useI18n } from "@/lib/i18n/provider";
import { useEffect, useId, useRef } from "react";
import Select from "@/components/ui/select";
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
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${self}-account`} className="field-label">
        {label ?? t("Instagram account")}
      </label>
      <Select
        id={`${self}-account`}
        value={value}
        onChange={(next) => {
          onChange(next);
          setCurrentAccount(next, self);
        }}
        options={[
          ...(includeAll ? [{ value: "all", label: t("All accounts") }] : []),
          ...accounts.map((account) => ({ value: account.id, label: `@${account.username}` })),
        ]}
        className="min-w-52"
      />
    </div>
  );
}
