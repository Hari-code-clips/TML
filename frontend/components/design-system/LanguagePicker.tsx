"use client";

/**
 * LanguagePicker — small dropdown that flips the concierge's reply
 * language. Backed by the zustand store's `locale`; persists to
 * localStorage so it survives reloads.
 *
 * Sits in TopBar's right slot. Default code "EN" with the globe icon.
 * Picking another row updates the store; the next user turn carries
 * `locale` on the request body, the Synthesizer prompt is steered, and
 * Sarvam speaks the reply in the matching language.
 */

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { LOCALES, findLocale } from "@/lib/locales";
import { useConversationStore } from "@/lib/store";

export default function LanguagePicker() {
  const locale = useConversationStore((s) => s.locale);
  const setLocale = useConversationStore((s) => s.setLocale);
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const current = findLocale(locale);

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (!wrapperRef.current) return;
      if (!wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div ref={wrapperRef} className="relative" data-testid="language-picker">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Concierge language · current ${current.english}`}
        data-testid="language-picker-btn"
        className={cn(
          "flex items-center gap-1 px-unit-sm py-[6px] rounded-full",
          "border border-outline-variant hover:border-primary/50",
          "text-on-surface font-mono text-[10px] uppercase tracking-widest",
          "transition-colors",
          open && "border-primary/50 bg-primary/5",
        )}
      >
        <span className="material-symbols-outlined text-[14px] text-primary" aria-hidden="true">
          language
        </span>
        <span className="text-primary">{current.short}</span>
        <span className="hidden md:inline text-on-surface-variant">·</span>
        <span className="hidden md:inline">{current.label}</span>
        <span
          className="material-symbols-outlined text-[14px] text-on-surface-variant"
          aria-hidden="true"
        >
          {open ? "expand_less" : "expand_more"}
        </span>
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="Pick concierge language"
          data-testid="language-picker-menu"
          className={cn(
            "absolute right-0 mt-1 z-50 min-w-[200px]",
            "bg-surface-container-lowest border border-outline-variant rounded-xl",
            "shadow-lg overflow-hidden",
          )}
        >
          {LOCALES.map((l) => {
            const active = l.code === locale;
            return (
              <li key={l.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  data-testid={`language-picker-option-${l.code}`}
                  onClick={() => {
                    setLocale(l.code);
                    setOpen(false);
                  }}
                  className={cn(
                    "w-full text-left px-unit-md py-unit-sm flex items-center gap-unit-sm",
                    "hover:bg-surface-container transition-colors",
                    active && "bg-primary/10",
                  )}
                >
                  <span
                    className={cn(
                      "font-mono text-[9px] uppercase tracking-widest w-7 text-center",
                      active ? "text-primary" : "text-on-surface-variant",
                    )}
                  >
                    {l.short}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span
                      className={cn(
                        "block text-body-md leading-none",
                        active ? "text-primary font-bold" : "text-on-surface",
                      )}
                    >
                      {l.label}
                    </span>
                    <span className="font-mono text-[10px] text-on-surface-variant mt-[2px] block">
                      {l.english} · {l.code}
                    </span>
                  </span>
                  {active && (
                    <span
                      className="material-symbols-outlined text-[16px] text-primary"
                      aria-hidden="true"
                    >
                      check
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
