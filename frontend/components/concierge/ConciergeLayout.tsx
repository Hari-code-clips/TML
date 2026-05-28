"use client";

/**
 * ConciergeLayout — Shared wrapper for all lifecycle tab pages.
 *
 * Provides:
 *   - TopBar with tab navigation
 *   - Main content area (CSS grid: 1fr [420px drawer when open])
 *   - Persistent ConciergeDrawer on the right rail
 *   - Bottom footer strip with helpline
 *   - EV theme switching based on visual payload
 *
 * Usage:
 *   <ConciergeLayout currentTab="explore">
 *     <ExplorePage />
 *   </ConciergeLayout>
 */

import type { ReactNode } from "react";
import { useEffect } from "react";
import TopBar from "@/components/design-system/TopBar";
import ConciergeDrawer from "./ConciergeDrawer";
import { useConversationStore } from "@/lib/store";
import { useTheme } from "@/lib/useTheme";
import type { TabKey } from "@/components/design-system/TabNav";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface ConciergeLayoutProps {
  currentTab: TabKey;
  children: ReactNode;
  /** Pass `true` when the current user is an owner (unlocks gated tabs). */
  isOwner?: boolean;
  /** Current lifecycle stage for the dot indicator on TabNav. */
  currentStage?: string;
  /** When true, shows the EV wordmark in TopBar. */
  evTheme?: boolean;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ConciergeLayout({
  currentTab,
  children,
  isOwner = false,
  currentStage,
  evTheme: evThemeProp = false,
}: ConciergeLayoutProps) {
  const { visualPayload } = useConversationStore();
  const { theme, setTheme } = useTheme();

  // EV theme switching: sniff powertrain from visual payload
  useEffect(() => {
    if (visualPayload?.type === "model_card") {
      const powertrain = (visualPayload.data as { powertrain?: string })
        ?.powertrain ?? "";
      const isEv =
        powertrain.toUpperCase() === "EV" ||
        powertrain.toLowerCase().includes("electric");
      setTheme(isEv ? "ev" : "default");
    }
  }, [visualPayload, setTheme]);

  const isEv = theme === "ev" || evThemeProp;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* TopBar with tab navigation */}
      <TopBar
        pageTitle="Sales Concierge"
        showTabs
        currentStage={currentStage}
        isOwner={isOwner}
        evTheme={isEv}
      />

      {/* Page content + drawer grid */}
      <div className="flex-1 flex overflow-hidden">
        {/* Main content */}
        <main className="flex-1 overflow-y-auto min-w-0">
          {children}
        </main>

        {/* Persistent Concierge Drawer — not shown on admin */}
        {currentTab !== "admin" && (
          <ConciergeDrawer currentTab={currentTab} />
        )}
      </div>

      {/* Helpline footer */}
      <footer className="border-t border-outline-variant bg-surface px-unit-lg py-unit-sm">
        <div className="max-w-container mx-auto flex items-center justify-between text-label-mono text-on-surface-variant">
          <span>
            Helpline{" "}
            <a
              href="tel:18002098282"
              className="text-primary hover:underline"
              data-testid="helpline-link"
            >
              1800 209 8282
            </a>
          </span>
          <span className="text-[10px] opacity-60">
            Tata Motors Limited
          </span>
        </div>
      </footer>
    </div>
  );
}
