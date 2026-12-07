"use client";

/**
 * The one checkbox of the signed-in app. A real <input type="checkbox">
 * inside a <label>: the input is invisible and covers the whole row, and the
 * drawn box right after it follows its :checked, :indeterminate,
 * :focus-visible and :disabled states (styles under .ui-check in
 * globals.css). The tick and the dash are always in the box and only change
 * opacity, so ticking never moves anything.
 */

import { useEffect, useRef } from "react";

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: React.ReactNode;
  description?: React.ReactNode;
  /** Required when there is no visible label. */
  "aria-label"?: string;
  indeterminate?: boolean;
  disabled?: boolean;
  /** Tables and filters. */
  dense?: boolean;
  name?: string;
  value?: string;
  className?: string;
}

export default function Checkbox({
  checked,
  onChange,
  label,
  description,
  "aria-label": ariaLabel,
  indeterminate = false,
  disabled,
  dense,
  name,
  value,
  className = "",
}: CheckboxProps) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current) input.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return (
    <label className={`ui-check ${dense ? "is-dense" : ""} ${disabled ? "is-disabled" : ""} ${className}`}>
      <input
        ref={input}
        type="checkbox"
        className="ui-check-input"
        checked={checked}
        disabled={disabled}
        name={name}
        value={value}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="ui-check-box" aria-hidden>
        <svg viewBox="0 0 12 12" className="ui-check-tick" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="m2.25 6.25 2.5 2.5 5-5.5" />
        </svg>
        <svg viewBox="0 0 12 12" className="ui-check-dash" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          <path d="M2.75 6h6.5" />
        </svg>
      </span>
      {(label || description) && (
        <span className="ui-check-text">
          {label && <span className="ui-check-label">{label}</span>}
          {description && <span className="ui-check-description">{description}</span>}
        </span>
      )}
    </label>
  );
}

/** On/off with an immediate effect. Same markup idea: a real checkbox with role="switch". */
export function Switch({
  checked,
  onChange,
  disabled,
  "aria-label": ariaLabel,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  return (
    <label className={`ui-switch ${disabled ? "is-disabled" : ""}`}>
      <input
        type="checkbox"
        role="switch"
        className="ui-switch-input"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="ui-switch-track" aria-hidden />
    </label>
  );
}
