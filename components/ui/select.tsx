"use client";

/**
 * The one list picker of the signed-in app. It replaces the browser's
 * <select>, whose open list is drawn by the operating system (square, grey,
 * Windows blue) and ignores the Tessera palette.
 *
 * The trigger is a button shaped like the text fields. The list opens in a
 * panel of its own, fixed to the viewport, so a card or a modal with overflow
 * cannot cut it; it opens upward when there is no room below. Keyboard:
 * Enter, Space or ArrowDown open; arrows, Home and End move; typing jumps to
 * an option; Enter picks; Esc and Tab close. Over ten options it gets a search
 * field.
 */

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/lib/i18n/provider";

export interface SelectOption {
  value: string;
  label: string;
  /** Short secondary text beside the label: a count, a status. */
  hint?: string;
  disabled?: boolean;
}

interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  /** Shown when no option matches the value. */
  placeholder?: string;
  /** Required when there is no visible <label htmlFor>. */
  "aria-label"?: string;
  id?: string;
  /** For forms that read the value on submit. */
  name?: string;
  required?: boolean;
  disabled?: boolean;
  /** "sm" for toolbars and pagination, "md" for forms. */
  size?: "sm" | "md";
  invalid?: boolean;
  className?: string;
}

const LIST_MAX = 280;
const GAP = 6;

export default function Select({
  value,
  onChange,
  options,
  placeholder,
  "aria-label": ariaLabel,
  id,
  name,
  required,
  disabled,
  size = "md",
  invalid,
  className = "",
}: SelectProps) {
  const { t } = useI18n();
  const auto = useId();
  const triggerId = id ?? `select-${auto}`;
  const listId = `${triggerId}-list`;
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [place, setPlace] = useState<{ top: number; left: number; min: number; max: number; up: boolean; height: number } | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const typed = useRef({ text: "", at: 0 });

  const searchable = options.length > 10;
  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return q ? options.filter((option) => option.label.toLocaleLowerCase().includes(q)) : options;
  }, [options, query]);
  const selected = options.find((option) => option.value === value);

  const place_ = useCallback(() => {
    const box = trigger.current?.getBoundingClientRect();
    if (!box) return;
    const height = Math.min(panel.current?.scrollHeight ?? LIST_MAX, LIST_MAX + (searchable ? 52 : 0));
    const below = window.innerHeight - box.bottom - GAP - 8;
    const above = box.top - GAP - 8;
    const up = below < height && above > below;
    // At least as wide as the trigger; up to 320 px when the options are longer.
    const min = Math.min(box.width, window.innerWidth - 16);
    const max = Math.min(Math.max(box.width, 320), window.innerWidth - 16);
    const drawn = panel.current?.offsetWidth ?? min;
    const width = Math.max(drawn, min);
    // Left-aligned with the trigger; when that would run off screen, align the
    // right edges instead so the panel still lines up with the field.
    const left =
      box.left + width <= window.innerWidth - 8
        ? Math.max(8, box.left)
        : Math.max(8, Math.min(box.right, window.innerWidth - 8) - width);
    setPlace({
      top: up ? box.top - GAP : box.bottom + GAP,
      left,
      min,
      max,
      up,
      height: Math.max(120, Math.min(LIST_MAX, up ? above : below)),
    });
  }, [searchable]);

  function openList() {
    if (disabled) return;
    setHost((trigger.current?.closest(".app-theme") as HTMLElement | null) ?? document.body);
    setQuery("");
    setActive(Math.max(0, options.findIndex((option) => option.value === value)));
    setOpen(true);
  }
  const close = useCallback((refocus = true) => {
    setOpen(false);
    setPlace(null);
    if (refocus) trigger.current?.focus();
  }, []);
  function pick(option: SelectOption | undefined) {
    if (!option || option.disabled) return;
    if (option.value !== value) onChange(option.value);
    close();
  }

  useLayoutEffect(() => {
    if (!open) return;
    place_();
    (searchable ? search.current : list.current)?.focus({ preventScroll: true });
  }, [open, place_, searchable]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panel.current?.contains(target) || trigger.current?.contains(target)) return;
      close(false);
    };
    const onMove = (event: Event) => {
      if (panel.current && event.target instanceof Node && panel.current.contains(event.target)) return;
      place_();
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    // Content loading above the trigger moves it without a scroll or resize.
    const layout = new ResizeObserver(() => place_());
    layout.observe(document.body);
    return () => {
      layout.disconnect();
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, close, place_]);

  // Keep the active option in view.
  useEffect(() => {
    if (!open || active < 0) return;
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function step(from: number, by: number) {
    if (!shown.length) return -1;
    let next = from;
    for (let i = 0; i < shown.length; i++) {
      next = (next + by + shown.length) % shown.length;
      if (!shown[next].disabled) return next;
    }
    return from;
  }

  function onListKey(event: React.KeyboardEvent) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActive((index) => step(index, 1));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActive((index) => step(index < 0 ? 0 : index, -1));
        break;
      case "Home":
        if (searchable && event.target === search.current) return;
        event.preventDefault();
        setActive(step(-1, 1));
        break;
      case "End":
        if (searchable && event.target === search.current) return;
        event.preventDefault();
        setActive(step(0, -1));
        break;
      case "Enter":
        event.preventDefault();
        pick(shown[active]);
        break;
      case " ":
        if (searchable && event.target === search.current) return;
        event.preventDefault();
        pick(shown[active]);
        break;
      case "Escape":
        event.preventDefault();
        close();
        break;
      case "Tab":
        close(false);
        break;
      default:
        if (!searchable && event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
          const now = Date.now();
          const text = (now - typed.current.at < 700 ? typed.current.text : "") + event.key.toLocaleLowerCase();
          typed.current = { text, at: now };
          const found = shown.findIndex((option) => !option.disabled && option.label.toLocaleLowerCase().startsWith(text));
          if (found >= 0) setActive(found);
        }
    }
  }

  function onTriggerKey(event: React.KeyboardEvent) {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      openList();
    }
  }

  const sizing = size === "sm" ? "h-8 pl-2.5 pr-2 text-[13px]" : "h-10 pl-3 pr-2.5 text-sm";

  return (
    <>
      <button
        ref={trigger}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onTriggerKey}
        className={`ui-select ${sizing} ${open ? "is-open" : ""} ${invalid ? "is-invalid" : ""} ${className}`}
      >
        <span className={`min-w-0 flex-1 truncate text-left ${selected ? "" : "text-muted"}`}>
          {selected ? selected.label : placeholder ?? ""}
        </span>
        <svg viewBox="0 0 16 16" aria-hidden className="ui-select-chevron h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="m4 6 4 4 4-4" />
        </svg>
      </button>
      {name && <input type="hidden" name={name} value={value} required={required} />}
      {open &&
        host &&
        createPortal(
          <div
            ref={panel}
            className={`ui-select-panel ${place?.up ? "is-up" : ""}`}
            style={{
              position: "fixed",
              left: place?.left ?? -9999,
              top: place ? (place.up ? undefined : place.top) : -9999,
              bottom: place?.up ? window.innerHeight - place.top : undefined,
              width: "max-content",
              minWidth: place?.min,
              maxWidth: place?.max ?? 320,
              visibility: place ? "visible" : "hidden",
            }}
            onKeyDown={onListKey}
          >
            {searchable && (
              <div className="p-1 pb-0">
                <input
                  ref={search}
                  type="search"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActive(0);
                  }}
                  placeholder={t("Search")}
                  aria-label={t("Search")}
                  aria-controls={listId}
                  aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
                  className="ui-field h-9 w-full px-2.5 text-sm"
                />
              </div>
            )}
            <ul
              ref={list}
              id={listId}
              role="listbox"
              tabIndex={-1}
              aria-labelledby={ariaLabel ? undefined : triggerId}
              aria-label={ariaLabel}
              aria-activedescendant={!searchable && active >= 0 ? `${listId}-${active}` : undefined}
              className="overflow-y-auto p-1 outline-none"
              style={{ maxHeight: place?.height ?? LIST_MAX }}
            >
              {shown.length === 0 && <li className="px-2.5 py-2 text-sm text-muted">{t("Nothing found")}</li>}
              {shown.map((option, index) => {
                const isSelected = option.value === value;
                return (
                  <li
                    key={option.value}
                    id={`${listId}-${index}`}
                    data-index={index}
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={option.disabled || undefined}
                    data-active={index === active || undefined}
                    onPointerMove={() => !option.disabled && setActive(index)}
                    onClick={() => pick(option)}
                    className="ui-select-option"
                  >
                    <span className={`min-w-0 flex-1 truncate ${isSelected ? "font-medium" : ""}`}>{option.label}</span>
                    {option.hint && <span className="shrink-0 text-xs text-muted">{option.hint}</span>}
                    <svg viewBox="0 0 16 16" aria-hidden className={`h-4 w-4 shrink-0 text-accent ${isSelected ? "" : "invisible"}`} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                      <path d="m3.5 8.5 3 3 6-7" />
                    </svg>
                  </li>
                );
              })}
            </ul>
          </div>,
          host,
        )}
    </>
  );
}
