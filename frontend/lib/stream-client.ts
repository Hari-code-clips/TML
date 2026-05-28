/**
 * SSE stream client for the turn API.
 *
 * Uses fetch() rather than EventSource because EventSource only supports GET.
 * Reads the response body line by line, parses SSE format, and yields typed events.
 *
 * SSE wire format:
 *   event: <name>\n
 *   data: <json>\n
 *   \n
 */

import type { GatedAction, NextAction, SubAgentOutput, VisualPayload } from "./types";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

// ---------------------------------------------------------------------------
// Typed event union
// ---------------------------------------------------------------------------

export type StreamEvent =
  | { type: "turn.start"; data: { turn_id: string } }
  | {
      type: "intent.extracted";
      data: {
        intents: Array<{ name: string; confidence: number; primary: boolean }>;
        entities: Record<string, unknown>;
        active_sub_agents: string[];
      };
    }
  | { type: "subagent.started"; data: { name: string } }
  | { type: "subagent.partial"; data: { name: string; summary: string } }
  | { type: "subagent.complete"; data: { name: string; output: SubAgentOutput } }
  | { type: "token.delta"; data: { text: string } }
  | { type: "visual.payload"; data: VisualPayload }
  | {
      type: "gated.surfaced";
      data: GatedAction;
    }
  | {
      type: "turn.complete";
      data: {
        turn_id: string;
        final_message: string;
        visual_payload: VisualPayload | null;
        provider_used: string;
        latency_ms: Record<string, number>;
        pending_confirmations: GatedAction[];
        suggested_next_actions?: NextAction[];
      };
    }
  | { type: "agent.thinking"; data: { name: string; bullet: string; index: number; total: number } }
  | { type: "error"; data: { message: string; code: number } };

// ---------------------------------------------------------------------------
// SSE line parser
// ---------------------------------------------------------------------------

function parseSseLine(
  lines: string[],
): { event: string; data: unknown } | null {
  let event = "message";
  let dataStr = "";

  for (const line of lines) {
    if (line.startsWith("event:")) {
      event = line.slice("event:".length).trim();
    } else if (line.startsWith("data:")) {
      dataStr = line.slice("data:".length).trim();
    }
  }

  if (!dataStr) return null;

  try {
    return { event, data: JSON.parse(dataStr) };
  } catch {
    return { event, data: dataStr };
  }
}

// ---------------------------------------------------------------------------
// Main streaming function
// ---------------------------------------------------------------------------

export async function* streamTurn(
  sessionId: string,
  text: string,
  opts?: { gated_confirmation_token?: string },
): AsyncGenerator<StreamEvent> {
  const body: Record<string, unknown> = { text };
  if (opts?.gated_confirmation_token) {
    body.gated_confirmation_token = opts.gated_confirmation_token;
  }

  const response = await fetch(
    `${BACKEND_URL}/api/sessions/${sessionId}/turns`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  if (!response.body) {
    throw new Error("Response body is null — SSE not supported");
  }

  const reader = response.body.getReader();
  yield* _readSseStream(reader);
}

/**
 * streamTurnWithContext — Same as streamTurn but includes `context.tab` in
 * the request body so the backend intent router can soft-weight routing.
 */
export async function* streamTurnWithContext(
  sessionId: string,
  text: string,
  tab: string,
  opts?: { gated_confirmation_token?: string },
): AsyncGenerator<StreamEvent> {
  const body: Record<string, unknown> = {
    text,
    context: { tab },
  };
  if (opts?.gated_confirmation_token) {
    body.gated_confirmation_token = opts.gated_confirmation_token;
  }

  const response = await fetch(
    `${BACKEND_URL}/api/sessions/${sessionId}/turns`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  if (!response.body) {
    throw new Error("Response body is null — SSE not supported");
  }

  const reader = response.body.getReader();
  yield* _readSseStream(reader);
}

/**
 * streamAgentTurn — Direct single-agent SSE stream (Phase H.3).
 * Hits /api/agents/{name}/turns — bypasses intent router.
 */
export async function* streamAgentTurn(
  agentName: string,
  text: string,
): AsyncGenerator<StreamEvent> {
  const response = await fetch(
    `${BACKEND_URL}/api/agents/${encodeURIComponent(agentName)}/turns`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({ text }),
    },
  );

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  if (!response.body) {
    throw new Error("Response body is null — SSE not supported");
  }

  const reader = response.body.getReader();
  yield* _readSseStream(reader);
}

// ---------------------------------------------------------------------------
// Internal SSE reader (shared by streamTurn and streamTurnWithContext)
// ---------------------------------------------------------------------------

async function* _readSseStream(
  reader: ReadableStreamDefaultReader<Uint8Array>,
): AsyncGenerator<StreamEvent> {
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let currentEventLines: string[] = [];

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // Process complete lines
      const lines = buffer.split("\n");
      // Keep last potentially incomplete line in buffer
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trimEnd();

        if (trimmed === "") {
          // Blank line = end of an SSE event block
          if (currentEventLines.length > 0) {
            const parsed = parseSseLine(currentEventLines);
            if (parsed) {
              yield { type: parsed.event, data: parsed.data } as StreamEvent;
            }
            currentEventLines = [];
          }
        } else {
          currentEventLines.push(trimmed);
        }
      }
    }

    // Handle any remaining buffered content
    if (buffer.length > 0) {
      const trimmed = buffer.trimEnd();
      if (trimmed) currentEventLines.push(trimmed);
    }
    if (currentEventLines.length > 0) {
      const parsed = parseSseLine(currentEventLines);
      if (parsed) {
        yield { type: parsed.event, data: parsed.data } as StreamEvent;
      }
    }
  } finally {
    reader.releaseLock();
  }
}
