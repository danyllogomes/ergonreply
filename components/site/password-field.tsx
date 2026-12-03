"use client";

import { useState } from "react";

/** A password field with an eye that shows and hides what was typed. */
export function PasswordField({
  id,
  name,
  showLabel,
  hideLabel,
}: {
  id: string;
  name: string;
  showLabel: string;
  hideLabel: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="signin-field">
      <input
        id={id}
        name={name}
        type={shown ? "text" : "password"}
        required
        autoComplete="current-password"
        style={{ paddingRight: 48 }}
      />
      <button
        type="button"
        className="signin-eye"
        onClick={() => setShown((value) => !value)}
        aria-label={shown ? hideLabel : showLabel}
        aria-pressed={shown}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
          <circle cx="12" cy="12" r="3" />
          {shown && <path d="m3 3 18 18" />}
        </svg>
      </button>
    </div>
  );
}

/** Marks its child as on screen the first time it scrolls into view. */
export function InView({ className, children }: { className: string; children: React.ReactNode }) {
  const [seen, setSeen] = useState(false);
  return (
    <div
      className={`${className} ${seen ? "is-in" : ""}`}
      ref={(node) => {
        if (!node || seen) return;
        const observer = new IntersectionObserver(([entry]) => {
          if (entry.isIntersecting) {
            setSeen(true);
            observer.disconnect();
          }
        });
        observer.observe(node);
        return () => observer.disconnect();
      }}
    >
      {children}
    </div>
  );
}
