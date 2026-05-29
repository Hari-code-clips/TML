"use client";

/**
 * ConciergeLayout — Shared wrapper for all lifecycle tab pages.
 *
 * Provides:
 *   - TopBar (sticky, 56px)
 *   - Main content area (full width — no rail drawer)
 *   - Floating ConciergeDrawer (popup, collapsed by default)
 *   - BottomUtilityBar (fixed, 56px) — NOT shown on admin
 *   - Floating chat button (bottom-right, above bottom bar)
 *
 * The drawer opens via:
 *   1. Floating chat bubble button
 *   2. Mic button in BottomUtilityBar
 *   3. The "How can we help" CTA pill on /explore
 */

import type { ReactNode } from "react";
import { useRef, useEffect } from "react";
import TopBar from "@/components/design-system/TopBar";
import BottomUtilityBar from "@/components/design-system/BottomUtilityBar";
import ConciergeDrawer from "./ConciergeDrawer";
import type { TabKey } from "@/components/design-system/TabNav";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface ConciergeLayoutProps {
  currentTab: TabKey;
  children: ReactNode;
  /** Pass true when the current user is an owner (unlocks gated tabs). */
  isOwner?: boolean;
  /** @deprecated kept for compat */
  currentStage?: string;
  /** @deprecated kept for compat — whole app is dark now */
  evTheme?: boolean;
  /** When true, the drawer starts open (e.g. concierge route). */
  drawerOpen?: boolean;
}

// ---------------------------------------------------------------------------
// Drawer API ref type
// ---------------------------------------------------------------------------

interface DrawerApi {
  open: () => void;
  triggerVoice: () => void;
  openWithMessage?: (msg: string) => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ConciergeLayout({
  currentTab,
  children,
  drawerOpen = false,
}: ConciergeLayoutProps) {
  const drawerApiRef = useRef<DrawerApi | null>(null);

  const isAdmin = currentTab === "admin";

  // Listen for the custom event fired by the Explore CTA pill
  useEffect(() => {
    function onOpenConcierge() {
      drawerApiRef.current?.open();
    }
    function onOpenConciergeWithMessage(e: Event) {
      const detail = (e as CustomEvent<{ message: string }>).detail;
      drawerApiRef.current?.open();
      if (detail?.message && drawerApiRef.current?.openWithMessage) {
        drawerApiRef.current.openWithMessage(detail.message);
      }
    }
    window.addEventListener("tata:open-concierge", onOpenConcierge);
    window.addEventListener("tata:open-concierge-with-message", onOpenConciergeWithMessage);
    return () => {
      window.removeEventListener("tata:open-concierge", onOpenConcierge);
      window.removeEventListener("tata:open-concierge-with-message", onOpenConciergeWithMessage);
    };
  }, []);

  function handleMicPress() {
    drawerApiRef.current?.triggerVoice();
  }

  function handleChatPress() {
    drawerApiRef.current?.open();
  }

  return (
    <div
      className="min-h-screen bg-background flex flex-col"
      style={{ paddingBottom: isAdmin ? 0 : "56px" }}
    >
      {/* TopBar */}
      <TopBar adminNav={isAdmin} adminActiveLink="dashboard" />

      {/* Page content — full width */}
      <main className="flex-1 overflow-y-auto min-w-0">
        {children}
      </main>

      {/* Concierge Drawer — not on admin */}
      {!isAdmin && (
        <ConciergeDrawer
          currentTab={currentTab}
          defaultOpen={drawerOpen}
          onRef={(api) => { drawerApiRef.current = api; }}
        />
      )}

      {/* BottomUtilityBar — not on admin */}
      {!isAdmin && (
        <BottomUtilityBar
          onMicPress={handleMicPress}
          onChatPress={handleChatPress}
        />
      )}
    </div>
  );
}
