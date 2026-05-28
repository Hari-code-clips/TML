/**
 * M4 concierge tests.
 *
 * Strategy:
 *   - Test the Zustand store state transitions directly.
 *   - Test the useTurnStream hook by injecting mock SSE events.
 *   - Test UI rendering of TranscriptBubble, ModelCard, GatedActionPrompt.
 *
 * We avoid rendering the full ConciergePage in most tests because
 * it depends on browser APIs (SpeechRecognition, scrollIntoView)
 * that are not available in jsdom. Instead we test the sub-units.
 */

import { render, screen, act, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { StreamEvent } from "@/lib/stream-client";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

vi.mock("@/lib/api", () => ({
  createSession: vi.fn().mockResolvedValue({
    id: "test-session-001",
    customer_id: null,
    started_at: new Date().toISOString(),
  }),
  confirmGated: vi.fn().mockResolvedValue({ confirmed: true, result: {} }),
  endSession: vi.fn().mockResolvedValue(undefined),
  getSession: vi.fn().mockResolvedValue({ id: "test-session-001", turns: [] }),
}));

vi.mock("@/lib/voice", () => ({
  createSpeechRecognition: vi.fn().mockReturnValue({
    start: vi.fn(),
    stop: vi.fn(),
    cancel: vi.fn(),
    supported: false,
  }),
  speak: vi.fn(),
}));

// ---------------------------------------------------------------------------
// Store reset between tests
// ---------------------------------------------------------------------------

import { useConversationStore } from "@/lib/store";

beforeEach(() => {
  useConversationStore.getState().reset();
  vi.clearAllMocks();
});

afterEach(() => {
  useConversationStore.getState().reset();
});

// ---------------------------------------------------------------------------
// 1. TranscriptBubble tests
// ---------------------------------------------------------------------------

import TranscriptBubble from "@/components/concierge/TranscriptBubble";

describe("TranscriptBubble", () => {
  it("renders concierge bubble with correct text", () => {
    render(
      <TranscriptBubble role="concierge">Hello, I am your concierge.</TranscriptBubble>,
    );
    expect(screen.getByText("Hello, I am your concierge.")).toBeInTheDocument();
  });

  it("renders user bubble with correct text", () => {
    render(
      <TranscriptBubble role="user">Show me the Nexon EV</TranscriptBubble>,
    );
    expect(screen.getByText("Show me the Nexon EV")).toBeInTheDocument();
  });

  it("shows blinking caret when streaming=true", () => {
    render(
      <TranscriptBubble role="concierge" streaming>
        Text so far
      </TranscriptBubble>,
    );
    expect(screen.getByText("▍")).toBeInTheDocument();
  });

  it("does not show caret when streaming=false", () => {
    render(
      <TranscriptBubble role="concierge" streaming={false}>
        Final text
      </TranscriptBubble>,
    );
    expect(screen.queryByText("▍")).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// 2. ModelCard tests
// ---------------------------------------------------------------------------

import ModelCard from "@/components/visual/ModelCard";

describe("ModelCard", () => {
  it("renders display_name in headline", () => {
    render(
      <ModelCard
        data={{
          model_id: "nexon_ev",
          display_name: "Nexon EV",
          starting_price_inr: 1399000,
        }}
      />,
    );
    expect(screen.getByText("Nexon EV")).toBeInTheDocument();
  });

  it("renders formatted price (Lakh notation for ≥100k)", () => {
    render(
      <ModelCard
        data={{
          model_id: "nexon_ev",
          display_name: "Nexon EV",
          starting_price_inr: 1399000,
        }}
      />,
    );
    // formatInr renders 13,99,000 as "₹13.99 L" — the Lakh notation
    expect(screen.getByText(/₹13\.99 L/)).toBeInTheDocument();
  });

  it("renders variant pills from data.variants", () => {
    render(
      <ModelCard
        data={{
          model_id: "nexon_ev",
          display_name: "Nexon EV",
          starting_price_inr: 1399000,
          variants: [
            { name: "Creative+ MR" },
            { name: "Empowered+ LR" },
          ],
        }}
      />,
    );
    expect(screen.getByRole("option", { name: "Creative+ MR" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Empowered+ LR" })).toBeInTheDocument();
  });

  it("calls onSendTurn when a variant is clicked", async () => {
    const onSendTurn = vi.fn();
    render(
      <ModelCard
        data={{
          model_id: "nexon_ev",
          display_name: "Nexon EV",
          starting_price_inr: 1399000,
          variants: [{ name: "Creative+ MR" }, { name: "Empowered+ LR" }],
        }}
        onSendTurn={onSendTurn}
      />,
    );
    const btn = screen.getByRole("option", { name: "Empowered+ LR" });
    await act(async () => { fireEvent.click(btn); });
    expect(onSendTurn).toHaveBeenCalledWith(
      expect.stringContaining("Empowered+ LR"),
    );
  });

  it("falls back to placeholder when hero_image_key is missing", () => {
    const { container } = render(
      <ModelCard
        data={{
          model_id: "unknown_model",
          display_name: "Unknown",
        }}
      />,
    );
    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    expect(img?.getAttribute("src") ?? "").toMatch(/(svg|placeholder|TATA)/i);
  });

  it("omits the EMI panel when starting_price_inr is missing", () => {
    render(
      <ModelCard
        data={{ model_id: "nexon_ev", display_name: "Nexon EV" }}
      />,
    );
    expect(screen.queryByText(/EMI · Tata Capital/i)).toBeNull();
  });

  it("renders Book a test drive and Reserve CTAs", () => {
    render(
      <ModelCard
        data={{ model_id: "nexon_ev", display_name: "Nexon EV", starting_price_inr: 1399000 }}
      />,
    );
    expect(screen.getByRole("button", { name: /Book a test drive/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reserve this vehicle/i })).toBeInTheDocument();
  });

  it("renders tagline_long as a quote-styled paragraph", () => {
    render(
      <ModelCard
        data={{
          model_id: "nexon_ev",
          display_name: "Nexon EV",
          tagline_long: "Say hello to the game-changer",
        }}
      />,
    );
    const el = screen.getByTestId("tagline-long");
    expect(el).toBeInTheDocument();
    expect(el.textContent).toContain("Say hello to the game-changer");
  });

  it("does not render tagline_long block when absent", () => {
    render(
      <ModelCard
        data={{ model_id: "nexon_ev", display_name: "Nexon EV" }}
      />,
    );
    expect(screen.queryByTestId("tagline-long")).toBeNull();
  });

  it("renders up to 6 key_features items", () => {
    const features = [
      "5-star NCAP", "6 airbags", "Sunroof", "ADAS", "Fast Charge", "V2L", "Extra"
    ];
    render(
      <ModelCard
        data={{
          model_id: "nexon_ev",
          display_name: "Nexon EV",
          key_features: features,
        }}
      />,
    );
    const items = screen.getAllByTestId("key-feature-item");
    // cap at 6
    expect(items).toHaveLength(6);
    expect(items[0].textContent).toContain("5-star NCAP");
  });

  it("omits key_features section when none provided", () => {
    render(
      <ModelCard
        data={{ model_id: "nexon_ev", display_name: "Nexon EV" }}
      />,
    );
    expect(screen.queryByTestId("key-features-section")).toBeNull();
  });

  it("renders gallery thumbnails when gallery_image_urls has multiple entries", () => {
    render(
      <ModelCard
        data={{
          model_id: "nexon_ev",
          display_name: "Nexon EV",
          gallery_image_urls: [
            "https://s7ap1.scene7.com/is/image/tatamotors/nexon-1",
            "https://s7ap1.scene7.com/is/image/tatamotors/nexon-2",
            "https://s7ap1.scene7.com/is/image/tatamotors/nexon-3",
          ],
        }}
      />,
    );
    const thumbs = screen.getAllByTestId("gallery-thumb");
    expect(thumbs).toHaveLength(3);
  });

  it("does not render gallery row when only 1 image", () => {
    render(
      <ModelCard
        data={{
          model_id: "nexon_ev",
          display_name: "Nexon EV",
          gallery_image_urls: ["https://s7ap1.scene7.com/is/image/tatamotors/nexon-1"],
        }}
      />,
    );
    expect(screen.queryByTestId("gallery-thumbnails")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 3. GatedActionPrompt tests
// ---------------------------------------------------------------------------

import GatedActionPrompt from "@/components/concierge/GatedActionPrompt";
import { confirmGated } from "@/lib/api";

const testAction = {
  token: "gated-token-abc",
  tool: "reserve_vehicle",
  summary: "Reserve Nexon EV for ₹25,000",
  expires_in_seconds: 300,
};

describe("GatedActionPrompt", () => {
  it("renders the action summary", () => {
    render(
      <GatedActionPrompt
        action={testAction}
        sessionId="test-session-001"
        onConfirmed={vi.fn()}
      />,
    );
    expect(
      screen.getByText("Reserve Nexon EV for ₹25,000"),
    ).toBeInTheDocument();
  });

  it("calls confirmGated with correct args when Confirm is clicked", async () => {
    const onConfirmed = vi.fn();
    render(
      <GatedActionPrompt
        action={testAction}
        sessionId="test-session-001"
        onConfirmed={onConfirmed}
      />,
    );
    const confirmBtn = screen.getByRole("button", { name: /confirm/i });
    await act(async () => { fireEvent.click(confirmBtn); });
    await waitFor(() => {
      expect(confirmGated).toHaveBeenCalledWith("test-session-001", {
        token: "gated-token-abc",
        tool: "reserve_vehicle",
        args: {},
      });
    });
  });

  it("clears pending gated state on Cancel", async () => {
    useConversationStore.getState().setPendingGated(testAction);
    render(
      <GatedActionPrompt
        action={testAction}
        sessionId="test-session-001"
        onConfirmed={vi.fn()}
      />,
    );
    const cancelBtn = screen.getByRole("button", { name: /cancel/i });
    await act(async () => { fireEvent.click(cancelBtn); });
    expect(useConversationStore.getState().pendingGated).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 4. Zustand store state transitions
// ---------------------------------------------------------------------------

describe("Conversation store — state transitions", () => {
  it("appendUserTurn adds a user entry to transcript", () => {
    const store = useConversationStore.getState();
    store.appendUserTurn("Show me the Nexon EV");
    expect(useConversationStore.getState().transcript).toHaveLength(1);
    expect(useConversationStore.getState().transcript[0].role).toBe("user");
    expect(useConversationStore.getState().transcript[0].text).toBe(
      "Show me the Nexon EV",
    );
  });

  it("appendConciergeBubble adds a streaming concierge entry", () => {
    const store = useConversationStore.getState();
    store.appendConciergeBubble();
    const t = useConversationStore.getState().transcript;
    expect(t).toHaveLength(1);
    expect(t[0].role).toBe("concierge");
    expect(t[0].streaming).toBe(true);
  });

  it("appendTokenDelta accumulates text in the streaming bubble", () => {
    const store = useConversationStore.getState();
    store.appendConciergeBubble();
    store.appendTokenDelta("The Nexon ");
    store.appendTokenDelta("EV is great.");
    const t = useConversationStore.getState().transcript;
    expect(t[0].text).toBe("The Nexon EV is great.");
  });

  it("finalizeConciergeBubble sets streaming=false", () => {
    const store = useConversationStore.getState();
    store.appendConciergeBubble();
    store.appendTokenDelta("Done.");
    store.finalizeConciergeBubble();
    const t = useConversationStore.getState().transcript;
    expect(t[0].streaming).toBe(false);
  });

  it("setVisualPayload updates visualPayload", () => {
    const store = useConversationStore.getState();
    const payload = {
      type: "model_card" as const,
      data: { model_id: "nexon_ev", display_name: "Nexon EV" },
      layout_hint: "right_panel" as const,
    };
    store.setVisualPayload(payload);
    expect(useConversationStore.getState().visualPayload).toEqual(payload);
  });

  it("setPendingGated sets pendingGated, clearPendingGated clears it", () => {
    const store = useConversationStore.getState();
    store.setPendingGated(testAction);
    expect(useConversationStore.getState().pendingGated).toEqual(testAction);
    store.clearPendingGated();
    expect(useConversationStore.getState().pendingGated).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 5. VisualPayloadRenderer tests
// ---------------------------------------------------------------------------

import VisualPayloadRenderer from "@/components/visual/VisualPayloadRenderer";

describe("VisualPayloadRenderer", () => {
  it("renders empty state when payload is null", () => {
    render(<VisualPayloadRenderer payload={null} />);
    expect(
      screen.getByText(/Vehicle information will appear here/i),
    ).toBeInTheDocument();
  });

  it("renders ModelCard when type is model_card", () => {
    render(
      <VisualPayloadRenderer
        payload={{
          type: "model_card",
          data: {
            model_id: "nexon_ev",
            display_name: "Nexon EV",
            starting_price_inr: 1399000,
          },
          layout_hint: "right_panel",
        }}
      />,
    );
    expect(screen.getByText("Nexon EV")).toBeInTheDocument();
  });

  it("renders Placeholder for unknown payload type", () => {
    render(
      <VisualPayloadRenderer
        // @ts-expect-error — testing unknown type
        payload={{ type: "unknown_future_type", data: {}, layout_hint: "right_panel" }}
      />,
    );
    expect(screen.getByText(/unknown_future_type/i)).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// 5. NextActionChips tests
// ---------------------------------------------------------------------------

import NextActionChips from "@/components/concierge/NextActionChips";

describe("NextActionChips", () => {
  it("renders one chip per action", () => {
    render(
      <NextActionChips
        actions={[
          { label: "Calculate my EMI", hint_text: "What's my EMI?", target_intent: "get_emi" },
          { label: "Add insurance", hint_text: "Get me insurance", target_intent: "get_insurance" },
        ]}
        onPick={vi.fn()}
      />,
    );
    const chips = screen.getAllByTestId("next-action-chip");
    expect(chips).toHaveLength(2);
    expect(chips[0].textContent).toContain("Calculate my EMI");
    expect(chips[1].textContent).toContain("Add insurance");
  });

  it("calls onPick with the hint_text when tapped", () => {
    const onPick = vi.fn();
    render(
      <NextActionChips
        actions={[{ label: "Book test drive", hint_text: "I'd like to book a test drive", target_intent: "book_test_drive" }]}
        onPick={onPick}
      />,
    );
    fireEvent.click(screen.getByTestId("next-action-chip"));
    expect(onPick).toHaveBeenCalledWith("I'd like to book a test drive");
  });

  it("renders nothing when actions list is empty", () => {
    const { container } = render(<NextActionChips actions={[]} onPick={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it("does not fire onPick when disabled", () => {
    const onPick = vi.fn();
    render(
      <NextActionChips
        actions={[{ label: "X", hint_text: "X", target_intent: null }]}
        onPick={onPick}
        disabled
      />,
    );
    fireEvent.click(screen.getByTestId("next-action-chip"));
    expect(onPick).not.toHaveBeenCalled();
  });
});
