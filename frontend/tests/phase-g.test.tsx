/**
 * Phase G — /demo storyboard + DispatchTheater tests.
 *
 * Tests:
 *   G.1 Demo script:
 *     - DEMO_CHAPTERS has 7 chapters
 *     - Each chapter has required fields
 *     - All chapters use real catalog data (non-placeholder model IDs)
 *     - ChapterProgressBar renders
 *
 *   G.2 DispatchTheater:
 *     - Does not render with < 2 agents
 *     - Renders lanes for >= 2 agents
 *     - Status icons present per lane
 *     - Synthesizing indicator shown when all done
 *
 *   G.3 TheLoopVisualization:
 *     - Renders without crashing
 *     - KPI strip present
 *     - SVG container present
 */

import { render, screen, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

// Mock EventSource so TheLoopVisualization doesn't try to connect
class MockEventSource {
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  close() {}
}
vi.stubGlobal("EventSource", MockEventSource);

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

// Mock next/image
vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...props} alt={(props.alt as string) ?? ""} />;
  },
}));

// ---------------------------------------------------------------------------
// Imports
// ---------------------------------------------------------------------------

import { DEMO_CHAPTERS } from "@/lib/demo-script";
import { useConversationStore } from "@/lib/store";
import type { TheaterAgentSlot } from "@/lib/store";

// ---------------------------------------------------------------------------
// G.1 Demo Script
// ---------------------------------------------------------------------------

describe("G.1 — Demo script", () => {
  it("has at least 7 chapters (Phase I adds chapter 8)", () => {
    expect(DEMO_CHAPTERS.length).toBeGreaterThanOrEqual(7);
  });

  it("chapter ids are sequential starting from 1", () => {
    const ids = DEMO_CHAPTERS.map((c) => c.id);
    const expected = Array.from({ length: DEMO_CHAPTERS.length }, (_, i) => i + 1);
    expect(ids).toEqual(expected);
  });

  it("each chapter has title, narration, behind_scenes and stage_kind", () => {
    for (const chapter of DEMO_CHAPTERS) {
      expect(chapter.title).toBeTruthy();
      expect(chapter.narration).toBeTruthy();
      expect(chapter.behind_scenes.length).toBeGreaterThanOrEqual(1);
      expect(chapter.stage_kind).toBeTruthy();
      expect(chapter.duration_ms).toBeGreaterThan(0);
    }
  });

  it("chapters use real catalog model IDs (no placeholder)", () => {
    const chapter1 = DEMO_CHAPTERS[0];
    const recs = chapter1.stage_props.top_recommendations as Array<{ model_id: string }>;
    const modelIds = recs.map((r) => r.model_id);
    // Should include real Tata model IDs from catalog
    expect(modelIds).toContain("curvv_ev");
    expect(modelIds).toContain("nexon_ev");
    expect(modelIds).toContain("harrier_ev");
  });

  it("chapter 2 (Configure & Quote) has EMI, insurance and exchange data", () => {
    const ch2 = DEMO_CHAPTERS[1];
    expect(ch2.stage_kind).toBe("finance_triple");
    expect(ch2.stage_props.emi).toBeTruthy();
    expect(ch2.stage_props.insurance).toBeTruthy();
    expect(ch2.stage_props.exchange).toBeTruthy();
  });

  it("chapter 7 (RSA Dispatch) has dispatch data with van details", () => {
    const ch7 = DEMO_CHAPTERS[6];
    expect(ch7.stage_kind).toBe("rsa_dispatch");
    const van = ch7.stage_props.nearest_van as Record<string, unknown>;
    expect(van.van_id).toBe("TM-7842");
    expect(van.technician_name).toBeTruthy();
    expect(van.eta_minutes).toBe(14);
  });

  it("behind_scenes log has at least 4 lines per chapter", () => {
    for (const chapter of DEMO_CHAPTERS) {
      expect(chapter.behind_scenes.length).toBeGreaterThanOrEqual(4);
    }
  });
});

// ---------------------------------------------------------------------------
// G.2 DispatchTheater component
// ---------------------------------------------------------------------------

describe("G.2 — DispatchTheater component", () => {
  const makeSlot = (
    name: string,
    status: TheaterAgentSlot["status"] = "running",
  ): TheaterAgentSlot => ({
    name,
    status,
    startedAt: Date.now(),
    toolCalls: [],
  });

  it("does not render when < 2 agents", async () => {
    const { default: DispatchTheater } = await import(
      "@/components/concierge/DispatchTheater"
    );
    const { container } = render(
      <DispatchTheater agents={{ sales: makeSlot("sales") }} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders the theater when >= 2 agents", async () => {
    const { default: DispatchTheater } = await import(
      "@/components/concierge/DispatchTheater"
    );
    render(
      <DispatchTheater
        agents={{
          sales: makeSlot("sales"),
          finance: makeSlot("finance"),
        }}
      />,
    );
    expect(screen.getByTestId("dispatch-theater")).toBeDefined();
  });

  it("renders a lane for each agent", async () => {
    const { default: DispatchTheater } = await import(
      "@/components/concierge/DispatchTheater"
    );
    render(
      <DispatchTheater
        agents={{
          sales: makeSlot("sales"),
          finance: makeSlot("finance"),
          ev_advisor: makeSlot("ev_advisor"),
        }}
      />,
    );
    expect(screen.getByTestId("theater-agent-lane-sales")).toBeDefined();
    expect(screen.getByTestId("theater-agent-lane-finance")).toBeDefined();
    expect(screen.getByTestId("theater-agent-lane-ev_advisor")).toBeDefined();
  });

  it("shows synthesizing indicator when all agents complete", async () => {
    const { default: DispatchTheater } = await import(
      "@/components/concierge/DispatchTheater"
    );
    render(
      <DispatchTheater
        agents={{
          sales: makeSlot("sales", "complete"),
          finance: makeSlot("finance", "complete"),
        }}
      />,
    );
    expect(screen.getByTestId("theater-synthesizing")).toBeDefined();
  });

  it("does NOT show synthesizing indicator while agents still running", async () => {
    const { default: DispatchTheater } = await import(
      "@/components/concierge/DispatchTheater"
    );
    render(
      <DispatchTheater
        agents={{
          sales: makeSlot("sales", "running"),
          finance: makeSlot("finance", "complete"),
        }}
      />,
    );
    expect(screen.queryByTestId("theater-synthesizing")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// G.3 TheLoopVisualization component
// ---------------------------------------------------------------------------

describe("G.3 — TheLoopVisualization component", () => {
  it("renders without crashing", async () => {
    const { default: TheLoopVisualization } = await import(
      "@/components/admin/TheLoopVisualization"
    );
    const { container } = render(<TheLoopVisualization />);
    expect(container).toBeDefined();
  });

  it("renders the loop SVG container", async () => {
    const { default: TheLoopVisualization } = await import(
      "@/components/admin/TheLoopVisualization"
    );
    render(<TheLoopVisualization />);
    expect(screen.getByTestId("loop-svg-container")).toBeDefined();
  });

  it("renders the KPI strip", async () => {
    const { default: TheLoopVisualization } = await import(
      "@/components/admin/TheLoopVisualization"
    );
    render(<TheLoopVisualization />);
    expect(screen.getByTestId("loop-kpi-strip")).toBeDefined();
  });

  it("KPI strip shows three metrics", async () => {
    const { default: TheLoopVisualization } = await import(
      "@/components/admin/TheLoopVisualization"
    );
    render(<TheLoopVisualization />);
    // Find items by test id pattern
    const container = screen.getByTestId("loop-kpi-strip");
    expect(container.textContent).toContain("EVENTS");
    expect(container.textContent).toContain("OUTCOMES");
    expect(container.textContent).toContain("WEIGHT");
  });
});

// ---------------------------------------------------------------------------
// G.2 Store — dispatch theater state transitions
// ---------------------------------------------------------------------------

describe("G.2 — Store theater state transitions", () => {
  beforeEach(() => {
    useConversationStore.getState().reset();
  });

  it("theater is not active initially", () => {
    const { dispatchTheater } = useConversationStore.getState();
    expect(dispatchTheater.active).toBe(false);
    expect(Object.keys(dispatchTheater.agents)).toHaveLength(0);
  });

  it("theater activates when 2nd agent starts", () => {
    const store = useConversationStore.getState();

    store.theaterAgentStarted("sales");
    expect(useConversationStore.getState().dispatchTheater.active).toBe(false);

    store.theaterAgentStarted("finance");
    expect(useConversationStore.getState().dispatchTheater.active).toBe(true);
  });

  it("theaterClear resets to inactive empty state", () => {
    const store = useConversationStore.getState();

    store.theaterAgentStarted("sales");
    store.theaterAgentStarted("finance");
    store.theaterClear();

    const { dispatchTheater } = useConversationStore.getState();
    expect(dispatchTheater.active).toBe(false);
    expect(Object.keys(dispatchTheater.agents)).toHaveLength(0);
  });

  it("theaterAgentComplete marks agent as complete", () => {
    const store = useConversationStore.getState();

    store.theaterAgentStarted("sales");
    store.theaterAgentComplete("sales");

    const { dispatchTheater } = useConversationStore.getState();
    expect(dispatchTheater.agents["sales"].status).toBe("complete");
    expect(dispatchTheater.agents["sales"].completedAt).toBeDefined();
  });
});
