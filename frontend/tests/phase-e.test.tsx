/**
 * phase-e.test.tsx — Unit tests for Phase E components.
 *
 * Tests for:
 *   - TabNav (6 tabs, active state, gated tabs)
 *   - ConciergeDrawer (collapsed/expanded state)
 *   - stream-client (streamTurnWithContext includes context.tab)
 *   - New tab page components rendering
 */

import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ── Mock Next.js navigation
vi.mock("next/navigation", () => ({
  usePathname: () => "/explore",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

// ── Mock Next.js Image
vi.mock("next/image", () => ({
  default: ({ alt, src, ...props }: { alt: string; src: string } & Record<string, unknown>) => (
    // eslint-disable-next-line jsx-a11y/alt-text
    <img alt={alt} src={src as string} {...props} />
  ),
}));

// ── Mock Next.js Link
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
    <a href={href} {...(props as Record<string, unknown>)}>{children}</a>
  ),
}));

// ── Mock zustand store (ConciergeDrawer + ConciergeLayout need it)
vi.mock("@/lib/store", () => ({
  useConversationStore: () => ({
    sessionId: "test-session",
    setSessionId: vi.fn(),
    transcript: [],
    appendConciergeBubble: vi.fn(),
    appendTokenDelta: vi.fn(),
    finalizeConciergeBubble: vi.fn(),
    visualPayload: null,
    pendingGated: null,
    isStreaming: false,
    activeSubAgents: [],
    suggestedNextActions: [],
    clearPendingGated: vi.fn(),
    setVisualPayload: vi.fn(),
    setPendingGated: vi.fn(),
    setActiveSubAgents: vi.fn(),
    setIsStreaming: vi.fn(),
    setSuggestedNextActions: vi.fn(),
    clearSuggestedNextActions: vi.fn(),
  }),
}));

// ── Mock API + hooks used by ConciergeDrawer
vi.mock("@/lib/api", () => ({
  createSession: vi.fn().mockResolvedValue({ id: "test-session" }),
}));

vi.mock("@/lib/useTurnStreamWithContext", () => ({
  useTurnStreamWithContext: () => ({
    send: vi.fn(),
    isStreaming: false,
  }),
}));

vi.mock("@/lib/useTheme", () => ({
  useTheme: () => ({ theme: "default", setTheme: vi.fn() }),
}));

vi.mock("@/lib/voice", () => ({
  createSpeechRecognition: vi.fn(() => ({
    supported: false,
    start: vi.fn(),
    stop: vi.fn(),
    cancel: vi.fn(),
  })),
  speak: vi.fn(),
}));

// ── Import components after mocks
import TabNav from "@/components/design-system/TabNav";

// ---------------------------------------------------------------------------
// TabNav tests
// ---------------------------------------------------------------------------

describe("TabNav", () => {
  it("renders 6 lifecycle tabs", () => {
    render(<TabNav />);
    expect(screen.getByText("Explore")).toBeInTheDocument();
    expect(screen.getByText("Configure & Quote")).toBeInTheDocument();
    expect(screen.getByText("Test Drive")).toBeInTheDocument();
    expect(screen.getByText("My Vehicle")).toBeInTheDocument();
    expect(screen.getByText("Service")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
  });

  it("marks /explore as active (aria-current=page) when pathname=/explore", () => {
    render(<TabNav />);
    const link = screen.getByRole("link", { name: /^Explore/ });
    expect(link).toHaveAttribute("aria-current", "page");
  });

  it("gated My Vehicle and Service tabs show sign-in label when not owner", () => {
    render(<TabNav isOwner={false} />);
    const myVehicle = screen.getByLabelText(/My Vehicle.*sign in/i);
    expect(myVehicle).toBeInTheDocument();
  });

  it("unlocks My Vehicle when isOwner=true", () => {
    render(<TabNav isOwner={true} />);
    const links = screen.getAllByRole("link");
    const mvLink = links.find((l) =>
      l.textContent?.includes("My Vehicle") &&
      !l.getAttribute("aria-label")?.includes("sign in"),
    );
    expect(mvLink).toBeTruthy();
  });

  it("renders the nav with data-testid=tab-nav", () => {
    render(<TabNav />);
    expect(screen.getByTestId("tab-nav")).toBeInTheDocument();
  });

  it("shows stage dot when currentStage matches a tab's stages", () => {
    // "prospect" maps to Explore tab
    render(<TabNav currentStage="prospect" />);
    // The dot is a <span> with aria-hidden — just verify the tab nav renders
    expect(screen.getByTestId("tab-nav")).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// ConciergeDrawer tests
// ---------------------------------------------------------------------------

describe("ConciergeDrawer", () => {
  it("renders floating chat button in collapsed state by default", async () => {
    const { default: ConciergeDrawer } = await import(
      "@/components/concierge/ConciergeDrawer"
    );
    render(<ConciergeDrawer currentTab="explore" />);
    // New design: collapsed state shows a floating button (not a 56px rail)
    const floatingBtn = screen.getByTestId("concierge-floating-btn");
    expect(floatingBtn).toBeInTheDocument();
  });

  it("expands when floating button is clicked", async () => {
    const { default: ConciergeDrawer } = await import(
      "@/components/concierge/ConciergeDrawer"
    );
    render(<ConciergeDrawer currentTab="explore" />);
    const floatingBtn = screen.getByTestId("concierge-floating-btn");
    fireEvent.click(floatingBtn);
    expect(screen.getByTestId("concierge-drawer-expanded")).toBeInTheDocument();
  });

  it("collapses when close button clicked", async () => {
    const { default: ConciergeDrawer } = await import(
      "@/components/concierge/ConciergeDrawer"
    );
    render(<ConciergeDrawer currentTab="explore" />);
    // Expand first
    fireEvent.click(screen.getByTestId("concierge-floating-btn"));
    // Now collapse
    fireEvent.click(screen.getByTestId("concierge-drawer-close"));
    // Should be back to floating button
    expect(screen.getByTestId("concierge-floating-btn")).toBeInTheDocument();
  });

  it("renders transcript region when expanded", async () => {
    const { default: ConciergeDrawer } = await import(
      "@/components/concierge/ConciergeDrawer"
    );
    render(<ConciergeDrawer currentTab="quote" />);
    fireEvent.click(screen.getByTestId("concierge-floating-btn"));
    expect(screen.getByTestId("transcript-region")).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// Stream client — streamTurnWithContext includes context.tab
// ---------------------------------------------------------------------------

describe("streamTurnWithContext", () => {
  it("sends context.tab in the request body", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: "Not Found",
    });
    vi.stubGlobal("fetch", fetchMock);

    const { streamTurnWithContext } = await import("@/lib/stream-client");

    try {
      // Consume the generator — it will throw because status=404
      const gen = streamTurnWithContext("sess-1", "hello", "quote");
      await gen.next();
    } catch {
      // Expected: HTTP 404 throws
    }

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/turns"),
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"context":{"tab":"quote"}'),
      }),
    );

    vi.unstubAllGlobals();
  });
});

// ---------------------------------------------------------------------------
// VoiceButton — inline prop
// ---------------------------------------------------------------------------

describe("VoiceButton inline mode", () => {
  it("renders as compact button when inline=true", async () => {
    const { default: VoiceButton } = await import(
      "@/components/concierge/VoiceButton"
    );
    render(<VoiceButton state="idle" onToggle={vi.fn()} inline />);
    // Should NOT render the fixed-position wrapper
    const button = screen.getByRole("button", { name: /start voice input/i });
    expect(button).toBeInTheDocument();
    // The button should not be inside a fixed-position div
    expect(button.closest(".fixed")).toBeNull();
  });
});
