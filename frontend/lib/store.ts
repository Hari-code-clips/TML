/**
 * Zustand conversation store for the /concierge surface.
 * All state lives here — no React Context API.
 */

import { create } from "zustand";
import type { GatedAction, NextAction, VisualPayload } from "./types";

// ---------------------------------------------------------------------------
// Transcript entry
// ---------------------------------------------------------------------------

export interface TranscriptEntry {
  id: string;
  role: "user" | "concierge";
  text: string;
  streaming?: boolean;
}

// ---------------------------------------------------------------------------
// Store shape
// ---------------------------------------------------------------------------

interface ConversationState {
  // Session
  sessionId: string | null;

  // Conversation transcript
  transcript: TranscriptEntry[];

  // Text being accumulated from token.delta events
  currentBubbleText: string;

  // Which sub-agents are active in the current turn
  activeSubAgents: string[];

  // The current visual payload (left panel)
  visualPayload: VisualPayload | null;

  // Pending gated action (blocks input until confirmed or cancelled)
  pendingGated: GatedAction | null;

  // Whether a turn is currently streaming
  isStreaming: boolean;

  // 2-3 cross-sell suggestions surfaced by the synthesizer for THIS turn.
  // Cleared at the start of every new turn so chips never feel stale.
  suggestedNextActions: NextAction[];

  // --- Actions ---
  setSessionId: (id: string) => void;
  appendUserTurn: (text: string) => void;
  appendConciergeBubble: () => void;
  appendTokenDelta: (text: string) => void;
  finalizeConciergeBubble: () => void;
  setVisualPayload: (payload: VisualPayload) => void;
  setPendingGated: (action: GatedAction) => void;
  clearPendingGated: () => void;
  setActiveSubAgents: (agents: string[]) => void;
  setIsStreaming: (value: boolean) => void;
  setSuggestedNextActions: (actions: NextAction[]) => void;
  clearSuggestedNextActions: () => void;
  reset: () => void;
}

// ---------------------------------------------------------------------------
// Store implementation
// ---------------------------------------------------------------------------

let _bubbleCounter = 0;

function nextId(): string {
  return `bubble-${++_bubbleCounter}-${Date.now()}`;
}

export const useConversationStore = create<ConversationState>()((set, get) => ({
  sessionId: null,
  transcript: [],
  currentBubbleText: "",
  activeSubAgents: [],
  visualPayload: null,
  pendingGated: null,
  isStreaming: false,
  suggestedNextActions: [],

  setSessionId: (id) => set({ sessionId: id }),

  appendUserTurn: (text) => {
    const entry: TranscriptEntry = { id: nextId(), role: "user", text };
    set((s) => ({ transcript: [...s.transcript, entry] }));
  },

  appendConciergeBubble: () => {
    // Start a new streaming concierge bubble (empty text, streaming=true)
    const entry: TranscriptEntry = {
      id: nextId(),
      role: "concierge",
      text: "",
      streaming: true,
    };
    set((s) => ({
      transcript: [...s.transcript, entry],
      currentBubbleText: "",
      isStreaming: true,
    }));
  },

  appendTokenDelta: (text) => {
    set((s) => {
      const newText = s.currentBubbleText + text;
      // Update the last concierge bubble (which should be streaming)
      const transcript = s.transcript.map((entry, idx) => {
        if (idx === s.transcript.length - 1 && entry.streaming) {
          return { ...entry, text: newText };
        }
        return entry;
      });
      return { transcript, currentBubbleText: newText };
    });
  },

  finalizeConciergeBubble: () => {
    set((s) => ({
      transcript: s.transcript.map((entry) =>
        entry.streaming ? { ...entry, streaming: false } : entry,
      ),
      currentBubbleText: "",
      isStreaming: false,
    }));
  },

  setVisualPayload: (payload) => set({ visualPayload: payload }),

  setPendingGated: (action) => set({ pendingGated: action }),

  clearPendingGated: () => set({ pendingGated: null }),

  setActiveSubAgents: (agents) => set({ activeSubAgents: agents }),

  setIsStreaming: (value) => set({ isStreaming: value }),

  setSuggestedNextActions: (actions) => set({ suggestedNextActions: actions }),
  clearSuggestedNextActions: () => set({ suggestedNextActions: [] }),

  reset: () =>
    set({
      sessionId: null,
      transcript: [],
      currentBubbleText: "",
      activeSubAgents: [],
      visualPayload: null,
      pendingGated: null,
      isStreaming: false,
      suggestedNextActions: [],
    }),
}));
