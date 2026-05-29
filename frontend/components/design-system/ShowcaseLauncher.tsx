"use client";

/**
 * ShowcaseLauncher — floating button + popover, mounted globally.
 *
 * Lets a presenter jump to any flagship feature in one tap during a jury
 * demo. Click the button → a slide-in panel lists every demo-worthy
 * surface with a one-line description and a "Open" link. Each route is
 * pre-context'd (chapter index, model id, admin tab, etc.) so the
 * feature is visible the moment the page lands.
 *
 * Sits bottom-left so it does not collide with the concierge chat bubble
 * at bottom-right.
 */

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

interface ShowcaseItem {
  id: string;
  name: string;
  description: string;
  href: string;
  icon: string;
  category: string;
  isNew?: boolean;
}

// All flagship features that should be 1-click reachable. Ordered by
// jury-demo flow: reasoning first, then vehicle, then trust, then revenue.
const SHOWCASE_ITEMS: ShowcaseItem[] = [
  // ── Agent Reasoning ───────────────────────────────────────────────────
  {
    id: "constellation",
    name: "Live Agent Constellation",
    description:
      "Watch 9 specialists fire in parallel. Intent classification + tool timeline + synthesizer chip — the moment that proves this isn't a chatbot.",
    href: "/demo",
    icon: "hub",
    category: "Agent Reasoning",
    isNew: true,
  },
  {
    id: "intent-trace",
    name: "Intent + Synthesizer chips",
    description:
      "The Intent Router's confidence, the matched intent name, and the Synthesizer's merge latency — surfaced inline as the turn streams.",
    href: "/demo?chapter=1",
    icon: "psychology",
    category: "Agent Reasoning",
    isNew: true,
  },
  {
    id: "provenance",
    name: "Provenance Pills",
    description:
      "Every number on screen carries its lineage: source · tool · latency · provider. Hover any pill to expand the popover.",
    href: "/demo?chapter=2",
    icon: "bolt",
    category: "Agent Reasoning",
    isNew: true,
  },

  // ── Vehicle & Color ──────────────────────────────────────────────────
  {
    id: "color-palette-harrier",
    name: "Color-accurate Harrier",
    description:
      "Tap a swatch — the hero image swaps and the radial backdrop tints with the Nitro Crimson hex. Auto-cycles colours every 2.4s.",
    href: "/concierge?model=harrier_ice",
    icon: "palette",
    category: "Vehicle & Color",
    isNew: true,
  },
  {
    id: "color-palette-curvv",
    name: "Color-accurate Curvv.ev",
    description:
      "5-colour palette · Empowered Oxide banner swap · cyan-tinted radial backdrop · auto-rotate.",
    href: "/concierge?model=curvv_ev",
    icon: "directions_car",
    category: "Vehicle & Color",
  },

  // ── Audit & Trust ────────────────────────────────────────────────────
  {
    id: "chain-integrity",
    name: "Audit chain integrity",
    description:
      "SHA-256 prev/next hash chain re-walks the entire audit log. Returns CHAIN VERIFIED or pinpoints the broken event id.",
    href: "/admin?admin=true&tab=audit",
    icon: "verified_user",
    category: "Audit & Trust",
    isNew: true,
  },

  // ── Revenue Acceleration ─────────────────────────────────────────────
  {
    id: "dealer-handoff",
    name: "Warm dealer handoff",
    description:
      "Lead-score gauge + nearest dealer + sales lead + callback SLA. Transparent score breakdown of every contributing signal.",
    href: "/showcase#dealer-handoff",
    icon: "handshake",
    category: "Revenue Acceleration",
    isNew: true,
  },

  // ── Visual payloads (the 5 previously orphaned) ──────────────────────
  {
    id: "model-comparison",
    name: "Model Comparison",
    description:
      "Side-by-side spec sheet for 2–3 models with attribute rows and CTAs.",
    href: "/showcase#model-comparison",
    icon: "compare_arrows",
    category: "Visual Payloads",
    isNew: true,
  },
  {
    id: "tco-comparison",
    name: "TCO: EV vs ICE",
    description:
      "Lifetime savings headline + per-side cost bar charts over N years.",
    href: "/showcase#tco-comparison",
    icon: "trending_down",
    category: "Visual Payloads",
    isNew: true,
  },
  {
    id: "charger-list",
    name: "Charger List",
    description:
      "Tata Power EZ stations nearby with kW, price, available-slots pills.",
    href: "/showcase#charger-list",
    icon: "ev_station",
    category: "Visual Payloads",
    isNew: true,
  },
  {
    id: "service-slots",
    name: "Service Slots",
    description:
      "Bookable service appointments at certified Tata centres next 7 days.",
    href: "/showcase#service-slots",
    icon: "event_available",
    category: "Visual Payloads",
    isNew: true,
  },

  // ── Voice ────────────────────────────────────────────────────────────
  {
    id: "voice",
    name: "Sarvam Indian voice (Anushka)",
    description:
      "Native Indian-English TTS via Sarvam. Send any chat message — the agent speaks in Anushka's voice, sentence-chunked so nothing cuts off.",
    href: "/concierge?model=curvv_ev",
    icon: "record_voice_over",
    category: "Voice",
  },
];

const CATEGORIES = [
  "Agent Reasoning",
  "Vehicle & Color",
  "Audit & Trust",
  "Revenue Acceleration",
  "Visual Payloads",
  "Voice",
];

export default function ShowcaseLauncher() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // Hide on /showcase itself — redundant there.
  const hideLauncher = pathname?.startsWith("/showcase");

  // Close on ESC.
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open]);

  // Keyboard shortcut: "?" or "/" opens the launcher (avoids collision
  // with the chat textarea — only fires when not focused on an input).
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (inEditable) return;
      if (e.key === "?" || (e.key === "/" && !e.metaKey && !e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const close = useCallback(() => setOpen(false), []);

  if (hideLauncher) return null;

  return (
    <>
      {/* Floating launcher button — bottom-left so it doesn't collide with
          the chat bubble at bottom-right. */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Open showcase launcher"
        data-testid="showcase-launcher-btn"
        className={cn(
          "fixed bottom-20 left-4 z-40",
          "h-12 px-4 rounded-full",
          "bg-primary text-on-primary border border-primary",
          "flex items-center gap-2",
          "shadow-glow hover:shadow-float transition-all duration-200 hover:scale-105",
          "font-mono text-[11px] uppercase tracking-widest",
        )}
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          {open ? "close" : "auto_awesome"}
        </span>
        SHOWCASE
        <span className="font-mono text-[9px] opacity-70 ml-1">/ KEY</span>
      </button>

      {open && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm animate-fadeIn"
            onClick={close}
            aria-hidden="true"
          />

          {/* Side panel — slides in from the left */}
          <aside
            role="dialog"
            aria-label="Showcase launcher"
            data-testid="showcase-launcher-panel"
            className={cn(
              "fixed top-0 left-0 z-50 h-full",
              "w-full sm:w-[480px]",
              "bg-surface-container-lowest border-r border-outline-variant",
              "flex flex-col",
              "animate-[slideInLeft_220ms_ease-out]",
            )}
            style={{ animationFillMode: "both" }}
          >
            {/* Header */}
            <div className="flex-shrink-0 flex items-center justify-between px-unit-md py-unit-sm border-b border-outline-variant">
              <div className="flex items-center gap-unit-sm">
                <span className="w-8 h-8 rounded-full bg-primary/15 flex items-center justify-center border border-primary/40">
                  <span
                    className="material-symbols-outlined text-primary text-[18px]"
                    aria-hidden="true"
                  >
                    auto_awesome
                  </span>
                </span>
                <div>
                  <p className="font-display font-bold text-on-surface text-body-md leading-none">
                    Showcase Launcher
                  </p>
                  <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest mt-[2px]">
                    Tap to jump · {SHOWCASE_ITEMS.length} features
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Close launcher"
                className="w-8 h-8 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {/* Hero CTA — full showcase page */}
            <Link
              href="/showcase"
              onClick={close}
              className={cn(
                "mx-unit-md mt-unit-md p-unit-md rounded-xl",
                "bg-primary/10 border border-primary/40 hover:bg-primary/15 transition-colors",
                "flex items-center justify-between gap-unit-sm",
              )}
            >
              <div className="flex items-center gap-unit-sm">
                <span
                  className="material-symbols-outlined text-primary text-[20px]"
                  aria-hidden="true"
                >
                  dashboard
                </span>
                <div>
                  <p className="font-display font-bold text-primary text-body-md leading-none">
                    Open the full Showcase index
                  </p>
                  <p className="font-mono text-[10px] text-on-surface-variant tracking-widest mt-[2px]">
                    Every feature rendered with real sample data
                  </p>
                </div>
              </div>
              <span
                className="material-symbols-outlined text-primary text-[18px]"
                aria-hidden="true"
              >
                arrow_forward
              </span>
            </Link>

            {/* Items, grouped by category */}
            <div className="flex-1 overflow-y-auto px-unit-md py-unit-md space-y-unit-md">
              {CATEGORIES.map((cat) => {
                const items = SHOWCASE_ITEMS.filter((i) => i.category === cat);
                if (items.length === 0) return null;
                return (
                  <section key={cat}>
                    <h3 className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest mb-unit-sm">
                      {cat}
                    </h3>
                    <ul className="flex flex-col gap-unit-xs">
                      {items.map((item) => (
                        <li key={item.id}>
                          <Link
                            href={item.href}
                            onClick={close}
                            data-testid={`showcase-item-${item.id}`}
                            className={cn(
                              "flex items-start gap-unit-sm p-unit-sm rounded-lg",
                              "border border-outline-variant/40 hover:border-primary/50",
                              "bg-surface-container-low hover:bg-surface-container",
                              "transition-colors",
                            )}
                          >
                            <span className="w-9 h-9 rounded-md bg-surface-container border border-outline-variant flex items-center justify-center flex-shrink-0">
                              <span
                                className="material-symbols-outlined text-primary text-[18px]"
                                aria-hidden="true"
                              >
                                {item.icon}
                              </span>
                            </span>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-unit-xs">
                                <p className="font-display font-bold text-on-surface text-body-sm leading-tight">
                                  {item.name}
                                </p>
                                {item.isNew && (
                                  <span className="font-mono text-[8px] uppercase tracking-widest bg-primary text-on-primary px-1 py-[1px] rounded">
                                    NEW
                                  </span>
                                )}
                              </div>
                              <p className="text-on-surface-variant text-[11px] leading-relaxed mt-[2px]">
                                {item.description}
                              </p>
                            </div>
                            <span
                              className="material-symbols-outlined text-on-surface-variant text-[14px] flex-shrink-0 mt-1"
                              aria-hidden="true"
                            >
                              arrow_forward
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>

            {/* Footer */}
            <div className="flex-shrink-0 px-unit-md py-unit-sm border-t border-outline-variant bg-surface-container-low">
              <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest">
                Tip · press <kbd className="px-1 py-0.5 rounded bg-surface-container border border-outline-variant text-primary">/</kbd> or <kbd className="px-1 py-0.5 rounded bg-surface-container border border-outline-variant text-primary">?</kbd> anywhere to reopen
              </p>
            </div>
          </aside>
        </>
      )}
    </>
  );
}
