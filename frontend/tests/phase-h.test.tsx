/**
 * Phase H tests — ThinkingTrace, InlineMediaPanel, voice functions, store
 */

import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import React from "react";

// ---------------------------------------------------------------------------
// ThinkingTrace
// ---------------------------------------------------------------------------

describe("ThinkingTrace", () => {
  it("renders nothing when agents is empty", async () => {
    const mod = await import("@/components/concierge/ThinkingTrace");
    const ThinkingTrace = mod.default;
    const { container } = render(
      React.createElement(ThinkingTrace, { agents: {}, isStreaming: false }),
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders collapsed toggle with step count", async () => {
    const mod = await import("@/components/concierge/ThinkingTrace");
    const ThinkingTrace = mod.default;
    render(
      React.createElement(ThinkingTrace, {
        agents: {
          sales: ["User wants Curvv EV", "Catalog hit: Curvv.ev"],
          finance: ["Computing EMI"],
        },
        isStreaming: false,
      }),
    );

    expect(screen.getByTestId("thinking-trace")).toBeTruthy();
    expect(screen.getByTestId("thinking-trace-toggle")).toBeTruthy();
    // Should show "3 steps" (2+1)
    const toggle = screen.getByTestId("thinking-trace-toggle");
    expect(toggle.textContent).toContain("3");
  });

  it("expands on click to show bullets", async () => {
    const mod = await import("@/components/concierge/ThinkingTrace");
    const ThinkingTrace = mod.default;
    render(
      React.createElement(ThinkingTrace, {
        agents: { sales: ["Analysed the request", "Found catalog match"] },
        isStreaming: false,
      }),
    );

    const toggle = screen.getByTestId("thinking-trace-toggle");
    fireEvent.click(toggle);

    expect(screen.getByTestId("thinking-trace-content")).toBeTruthy();
    expect(screen.getByText("Analysed the request")).toBeTruthy();
    expect(screen.getByText("Found catalog match")).toBeTruthy();
  });

  it("shows streaming indicator when isStreaming=true", async () => {
    const mod = await import("@/components/concierge/ThinkingTrace");
    const ThinkingTrace = mod.default;
    render(
      React.createElement(ThinkingTrace, {
        agents: { sales: ["Processing"] },
        isStreaming: true,
      }),
    );

    const toggle = screen.getByTestId("thinking-trace-toggle");
    // Streaming pulse indicator should be in toggle
    const pulseEl = toggle.querySelector(".animate-pulse");
    expect(pulseEl).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// InlineMediaPanel
// ---------------------------------------------------------------------------

describe("InlineMediaPanel", () => {
  it("renders model card hero for model_card type", async () => {
    const mod = await import("@/components/concierge/InlineMediaPanel");
    const InlineMediaPanel = mod.default;
    render(
      React.createElement(InlineMediaPanel, {
        visualPayload: {
          type: "model_card",
          data: {
            model_id: "curvv_ev",
            display_name: "Curvv.ev",
            hero_image_key: "curvv-ev-01",
          },
          layout_hint: "right_panel",
        },
      }),
    );

    expect(screen.getByTestId("inline-model-hero")).toBeTruthy();
  });

  it("renders nothing for unsupported types", async () => {
    const mod = await import("@/components/concierge/InlineMediaPanel");
    const InlineMediaPanel = mod.default;
    const { container } = render(
      React.createElement(InlineMediaPanel, {
        visualPayload: {
          type: "emi_panel",
          data: {},
          layout_hint: "right_panel",
        },
      }),
    );

    // Should render null for non-media types
    expect(container.firstChild).toBeNull();
  });

  it("renders generated images grid", async () => {
    const mod = await import("@/components/concierge/InlineMediaPanel");
    const InlineMediaPanel = mod.default;
    render(
      React.createElement(InlineMediaPanel, {
        visualPayload: {
          type: "generated_image",
          data: {
            images: [
              { url: "https://example.com/img1.jpg", prompt: "Family in Curvv" },
              { url: "https://example.com/img2.jpg", prompt: "City drive" },
            ],
          },
          layout_hint: "right_panel",
        },
      }),
    );

    expect(screen.getByTestId("inline-generated-images")).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Store — thinking trace actions
// ---------------------------------------------------------------------------

describe("ConversationStore thinking trace", () => {
  it("appendTurnThinkingBullet adds bullets per agent", async () => {
    const { useConversationStore } = await import("@/lib/store");

    useConversationStore.getState().reset();

    const { appendTurnThinkingBullet, clearTurnThinking } = useConversationStore.getState();

    appendTurnThinkingBullet("sales", "User wants Nexon EV");
    appendTurnThinkingBullet("sales", "Catalog match found");
    appendTurnThinkingBullet("finance", "Computing EMI");

    const { currentTurnThinking } = useConversationStore.getState();
    expect(currentTurnThinking.sales).toHaveLength(2);
    expect(currentTurnThinking.finance).toHaveLength(1);
    expect(currentTurnThinking.sales[0]).toBe("User wants Nexon EV");

    clearTurnThinking();
    expect(useConversationStore.getState().currentTurnThinking).toEqual({});
  });

  it("setTurnThinking replaces bullets for an agent", async () => {
    const { useConversationStore } = await import("@/lib/store");

    useConversationStore.getState().reset();
    const { setTurnThinking } = useConversationStore.getState();

    setTurnThinking("sales", ["step 1", "step 2", "step 3"]);
    const { currentTurnThinking } = useConversationStore.getState();
    expect(currentTurnThinking.sales).toHaveLength(3);
  });

  it("setCurrentBubbleMedia sets and resets correctly", async () => {
    const { useConversationStore } = await import("@/lib/store");

    useConversationStore.getState().reset();
    const { setCurrentBubbleMedia } = useConversationStore.getState();

    const payload = { type: "model_card" as const, data: { model_id: "nexon_ev" }, layout_hint: "right_panel" as const };
    setCurrentBubbleMedia(payload);
    expect(useConversationStore.getState().currentBubbleMedia).toEqual(payload);

    setCurrentBubbleMedia(null);
    expect(useConversationStore.getState().currentBubbleMedia).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// speakBrowser and speakElevenLabs exports
// ---------------------------------------------------------------------------

describe("voice exports", () => {
  it("speakBrowser is exported from voice.ts", async () => {
    const voiceModule = await import("@/lib/voice");
    expect(typeof voiceModule.speakBrowser).toBe("function");
  });

  it("speakElevenLabs is exported from voice.ts", async () => {
    const voiceModule = await import("@/lib/voice");
    expect(typeof voiceModule.speakElevenLabs).toBe("function");
  });

  it("speak is exported from voice.ts", async () => {
    const voiceModule = await import("@/lib/voice");
    expect(typeof voiceModule.speak).toBe("function");
  });
});
