"use client";

/**
 * TabNav — Horizontal lifecycle-tab navigation bar.
 *
 * Displays 6 lifecycle tabs as a pill row below the TopBar wordmark strip.
 * Active tab: primary colour fill. Others: outline style.
 * Mobile (<768px): horizontally-scrolling pill row.
 * A small dot appears on the tab that matches the customer's current lifecycle
 * stage (passed via the `currentStage` prop).
 *
 * Usage:
 *   <TabNav activeTab="explore" currentStage="prospect" />
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

// ---------------------------------------------------------------------------
// Tab definitions — order matches spec §E.1
// ---------------------------------------------------------------------------

export type TabKey =
  | "explore"
  | "quote"
  | "test-drive"
  | "my-vehicle"
  | "service"
  | "admin";

interface TabDef {
  key: TabKey;
  label: string;
  href: string;
  /** Which lifecycle stages map to this tab for the dot indicator */
  stages: string[];
}

const TABS: TabDef[] = [
  {
    key: "explore",
    label: "Explore",
    href: "/explore",
    stages: ["prospect", "awareness", "research"],
  },
  {
    key: "quote",
    label: "Configure & Quote",
    href: "/quote",
    stages: ["research", "decision"],
  },
  {
    key: "test-drive",
    label: "Test Drive",
    href: "/test-drive",
    stages: ["decision"],
  },
  {
    key: "my-vehicle",
    label: "My Vehicle",
    href: "/my-vehicle",
    stages: ["buyer", "owner", "onboarding", "daily", "lifecycle", "loyalty"],
  },
  {
    key: "service",
    label: "Service",
    href: "/service",
    stages: ["service", "crisis"],
  },
  {
    key: "admin",
    label: "Admin",
    href: "/admin?admin=true",
    stages: [],
  },
];

// ---------------------------------------------------------------------------
// Gated tab keys — require an owner/authenticated state
// ---------------------------------------------------------------------------
const OWNER_TABS: TabKey[] = ["my-vehicle", "service"];

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface TabNavProps {
  /** The lifecycle stage of the current customer (from customer_profiles). */
  currentStage?: string;
  /** When true, user is authenticated as an owner (unlocks My Vehicle / Service). */
  isOwner?: boolean;
  className?: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TabNav({
  currentStage,
  isOwner = false,
  className,
}: TabNavProps) {
  const pathname = usePathname();

  function isActive(tab: TabDef): boolean {
    if (tab.key === "admin") return pathname.startsWith("/admin");
    return pathname === tab.href || pathname.startsWith(`/${tab.key}`);
  }

  function isCurrentStage(tab: TabDef): boolean {
    if (!currentStage) return false;
    return tab.stages.includes(currentStage.toLowerCase());
  }

  function isGated(tab: TabDef): boolean {
    return OWNER_TABS.includes(tab.key) && !isOwner;
  }

  return (
    <nav
      aria-label="Lifecycle navigation"
      className={cn(
        "w-full bg-surface border-b border-outline-variant",
        "overflow-x-auto scrollbar-none",
        className,
      )}
      data-testid="tab-nav"
    >
      <div className="max-w-container mx-auto px-unit-lg">
        <ul className="flex gap-unit-xs py-2 min-w-max">
          {TABS.map((tab) => {
            const active = isActive(tab);
            const gated = isGated(tab);
            const stage = isCurrentStage(tab);

            return (
              <li key={tab.key} className="relative">
                <Link
                  href={gated ? "/explore" : tab.href}
                  aria-label={
                    gated
                      ? `${tab.label} — sign in to access`
                      : tab.label
                  }
                  aria-current={active ? "page" : undefined}
                  data-testid={`tab-${tab.key}`}
                  className={cn(
                    "flex items-center gap-1 px-unit-md py-[6px] rounded-full text-body-sm font-medium transition-all whitespace-nowrap select-none",
                    active
                      ? "bg-primary text-on-primary"
                      : "border border-outline-variant text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low",
                    gated && "opacity-50 cursor-not-allowed pointer-events-none",
                  )}
                >
                  {tab.label}

                  {/* Lock icon for gated tabs */}
                  {gated && (
                    <span
                      className="material-symbols-outlined text-[12px] leading-none"
                      aria-hidden="true"
                    >
                      lock
                    </span>
                  )}

                  {/* Stage dot — subtle highlight on the most-relevant tab */}
                  {stage && !active && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-tertiary inline-block"
                      aria-hidden="true"
                    />
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
