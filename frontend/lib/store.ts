/**
 * Zustand conversation store for the /concierge surface.
 * All state lives here — no React Context API.
 */

import { create } from "zustand";
import type { GatedAction, NextAction, VisualPayload } from "./types";

// ---------------------------------------------------------------------------
// Dispatch Theater types (G.2)
// ---------------------------------------------------------------------------

export interface ToolCallEntry {
  tool: string;
  startedAt: number;
  durationMs?: number;
}

export type AgentStatus =
  | "queued"
  | "running"
  | "complete"
  | "partial"
  | "failed";

export interface TheaterAgentSlot {
  name: string;
  status: AgentStatus;
  startedAt: number;
  completedAt?: number;
  toolCalls: ToolCallEntry[];
}

export interface DispatchTheaterState {
  active: boolean;
  agents: Record<string, TheaterAgentSlot>;
}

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

  // Active locale (BCP-47, e.g. "hi-IN"). Drives both the LLM reply
  // language (Synthesizer prompt) and the Sarvam TTS target language.
  // Persisted to localStorage so a returning customer keeps their pick.
  locale: string;

  // Conversation transcript
  transcript: TranscriptEntry[];

  // Text being accumulated from token.delta events
  currentBubbleText: string;

  // Which sub-agents are active in the current turn
  activeSubAgents: string[];

  // The current visual payload (left panel)
  visualPayload: VisualPayload | null;

  // The current visual payload attached to the streaming bubble (H.4)
  currentBubbleMedia: VisualPayload | null;

  // Pending gated action (blocks input until confirmed or cancelled)
  pendingGated: GatedAction | null;

  // Whether a turn is currently streaming
  isStreaming: boolean;

  // 2-3 cross-sell suggestions surfaced by the synthesizer for THIS turn.
  // Cleared at the start of every new turn so chips never feel stale.
  suggestedNextActions: NextAction[];

  // Dispatch Theater (G.2) — parallel multi-agent visualization
  dispatchTheater: DispatchTheaterState;

  // Phase H — thinking trace per agent for the current turn
  currentTurnThinking: Record<string, string[]>;

  // --- Actions ---
  setSessionId: (id: string) => void;
  setLocale: (locale: string) => void;
  appendUserTurn: (text: string) => void;
  appendConciergeBubble: () => void;
  appendTokenDelta: (text: string) => void;
  finalizeConciergeBubble: () => void;
  setVisualPayload: (payload: VisualPayload) => void;
  setCurrentBubbleMedia: (payload: VisualPayload | null) => void;
  setPendingGated: (action: GatedAction) => void;
  clearPendingGated: () => void;
  setActiveSubAgents: (agents: string[]) => void;
  setIsStreaming: (value: boolean) => void;
  setSuggestedNextActions: (actions: NextAction[]) => void;
  clearSuggestedNextActions: () => void;
  // Dispatch Theater actions
  theaterAgentStarted: (name: string) => void;
  theaterAgentToolCall: (name: string, tool: string) => void;
  theaterAgentPartial: (name: string) => void;
  theaterAgentComplete: (name: string) => void;
  theaterAgentFailed: (name: string) => void;
  theaterClear: () => void;
  // Phase H — thinking trace actions
  setTurnThinking: (agent: string, bullets: string[]) => void;
  appendTurnThinkingBullet: (agent: string, bullet: string) => void;
  clearTurnThinking: () => void;
  reset: () => void;
}

// ---------------------------------------------------------------------------
// Store implementation
// ---------------------------------------------------------------------------

let _bubbleCounter = 0;

function nextId(): string {
  return `bubble-${++_bubbleCounter}-${Date.now()}`;
}

const EMPTY_THEATER: DispatchTheaterState = { active: false, agents: {} };

const LOCALE_KEY = "tata.locale";
function readPersistedLocale(): string {
  if (typeof localStorage === "undefined") return "en-IN";
  return localStorage.getItem(LOCALE_KEY) || "en-IN";
}

export const useConversationStore = create<ConversationState>()((set, get) => ({
  sessionId: null,
  locale: readPersistedLocale(),
  transcript: [],
  currentBubbleText: "",
  activeSubAgents: [],
  visualPayload: null,
  currentBubbleMedia: null,
  pendingGated: null,
  isStreaming: false,
  suggestedNextActions: [],
  dispatchTheater: EMPTY_THEATER,
  currentTurnThinking: {},

  setSessionId: (id) => set({ sessionId: id }),

  setLocale: (locale) => {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LOCALE_KEY, locale);
    }
    set({ locale });
  },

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

  setCurrentBubbleMedia: (payload) => set({ currentBubbleMedia: payload }),

  setPendingGated: (action) => set({ pendingGated: action }),

  clearPendingGated: () => set({ pendingGated: null }),

  setActiveSubAgents: (agents) => set({ activeSubAgents: agents }),

  setIsStreaming: (value) => set({ isStreaming: value }),

  setSuggestedNextActions: (actions) => set({ suggestedNextActions: actions }),
  clearSuggestedNextActions: () => set({ suggestedNextActions: [] }),

  // ── Dispatch Theater ────────────────────────────────────────────────────

  theaterAgentStarted: (name) =>
    set((s) => {
      const slot: TheaterAgentSlot = {
        name,
        status: "running",
        startedAt: Date.now(),
        toolCalls: [],
      };
      const agents = { ...s.dispatchTheater.agents, [name]: slot };
      return {
        dispatchTheater: {
          active: Object.keys(agents).length >= 2,
          agents,
        },
      };
    }),

  theaterAgentToolCall: (name, tool) =>
    set((s) => {
      const existing = s.dispatchTheater.agents[name];
      if (!existing) return s;
      const entry: ToolCallEntry = { tool, startedAt: Date.now() };
      const updated: TheaterAgentSlot = {
        ...existing,
        toolCalls: [...existing.toolCalls, entry],
      };
      return {
        dispatchTheater: {
          ...s.dispatchTheater,
          agents: { ...s.dispatchTheater.agents, [name]: updated },
        },
      };
    }),

  theaterAgentPartial: (name) =>
    set((s) => {
      const existing = s.dispatchTheater.agents[name];
      if (!existing) return s;
      const updated: TheaterAgentSlot = { ...existing, status: "partial" };
      return {
        dispatchTheater: {
          ...s.dispatchTheater,
          agents: { ...s.dispatchTheater.agents, [name]: updated },
        },
      };
    }),

  theaterAgentComplete: (name) =>
    set((s) => {
      const existing = s.dispatchTheater.agents[name];
      if (!existing) return s;
      const updated: TheaterAgentSlot = {
        ...existing,
        status: "complete",
        completedAt: Date.now(),
      };
      return {
        dispatchTheater: {
          ...s.dispatchTheater,
          agents: { ...s.dispatchTheater.agents, [name]: updated },
        },
      };
    }),

  theaterAgentFailed: (name) =>
    set((s) => {
      const existing = s.dispatchTheater.agents[name];
      if (!existing) return s;
      const updated: TheaterAgentSlot = {
        ...existing,
        status: "failed",
        completedAt: Date.now(),
      };
      return {
        dispatchTheater: {
          ...s.dispatchTheater,
          agents: { ...s.dispatchTheater.agents, [name]: updated },
        },
      };
    }),

  theaterClear: () => set({ dispatchTheater: EMPTY_THEATER }),

  // Phase H — thinking trace actions
  setTurnThinking: (agent, bullets) =>
    set((s) => ({
      currentTurnThinking: { ...s.currentTurnThinking, [agent]: bullets },
    })),

  appendTurnThinkingBullet: (agent, bullet) =>
    set((s) => {
      const existing = s.currentTurnThinking[agent] ?? [];
      return {
        currentTurnThinking: {
          ...s.currentTurnThinking,
          [agent]: [...existing, bullet],
        },
      };
    }),

  clearTurnThinking: () => set({ currentTurnThinking: {} }),

  reset: () =>
    set({
      sessionId: null,
      transcript: [],
      currentBubbleText: "",
      activeSubAgents: [],
      visualPayload: null,
      currentBubbleMedia: null,
      pendingGated: null,
      isStreaming: false,
      suggestedNextActions: [],
      dispatchTheater: EMPTY_THEATER,
      currentTurnThinking: {},
    }),
}));
