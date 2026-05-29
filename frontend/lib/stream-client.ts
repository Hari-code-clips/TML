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
  | {
      type: "language.detected";
      data: {
        picker_locale: string;     // what the LanguagePicker was set to
        detected_locale: string;   // what we actually detected
        auto_overridden: boolean;  // true when picker_locale != detected_locale
      };
    }
  | { type: "error"; data: { message: string; code: number } }
  // Resilience events — surfaced by the client itself, not by the server.
  // The UI can render a transient "reconnecting…" hint, and treat
  // `stream.dropped` as a graceful turn-failure with no retry on the user's
  // behalf (turns aren't server-side resumable, so duplicating a POST risks
  // a duplicate write).
  | { type: "stream.reconnecting"; data: { attempt: number; nextDelayMs: number } }
  | { type: "stream.dropped"; data: { reason: string; recoverable: boolean } };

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
  opts?: { gated_confirmation_token?: string; locale?: string },
): AsyncGenerator<StreamEvent> {
  const body: Record<string, unknown> = { text };
  if (opts?.gated_confirmation_token) {
    body.gated_confirmation_token = opts.gated_confirmation_token;
  }
  if (opts?.locale) {
    body.locale = opts.locale;
  }

  yield* _connectWithRetry(
    `${BACKEND_URL}/api/sessions/${sessionId}/turns`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(body),
    },
  );
}

/**
 * streamTurnWithContext — Same as streamTurn but includes `context.tab` in
 * the request body so the backend intent router can soft-weight routing.
 */
export async function* streamTurnWithContext(
  sessionId: string,
  text: string,
  tab: string,
  opts?: { gated_confirmation_token?: string; locale?: string },
): AsyncGenerator<StreamEvent> {
  const body: Record<string, unknown> = {
    text,
    context: { tab },
  };
  if (opts?.gated_confirmation_token) {
    body.gated_confirmation_token = opts.gated_confirmation_token;
  }
  if (opts?.locale) {
    body.locale = opts.locale;
  }

  yield* _connectWithRetry(
    `${BACKEND_URL}/api/sessions/${sessionId}/turns`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(body),
    },
  );
}

/**
 * streamAgentTurn — Direct single-agent SSE stream (Phase H.3).
 * Hits /api/agents/{name}/turns — bypasses intent router.
 */
export async function* streamAgentTurn(
  agentName: string,
  text: string,
): AsyncGenerator<StreamEvent> {
  yield* _connectWithRetry(
    `${BACKEND_URL}/api/agents/${encodeURIComponent(agentName)}/turns`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify({ text }),
    },
  );
}

// ---------------------------------------------------------------------------
// Resilient connector — retries the initial fetch with jittered backoff.
//
// IMPORTANT: we only retry the *connect* phase. Once the SSE response body
// has started streaming events server-side, the server has begun graph
// execution — retrying the POST would duplicate the turn. Mid-stream
// failures surface as a `stream.dropped` event for the UI to handle.
// ---------------------------------------------------------------------------

interface RetryOpts {
  maxAttempts?: number;     // default 3 (initial + 2 retries)
  baseDelayMs?: number;     // default 300ms
  factor?: number;          // default 2.5x  (≈300 / 750 / 1875ms)
  jitterMs?: number;        // default 120ms ± uniform
}

async function* _connectWithRetry(
  url: string,
  init: RequestInit,
  opts: RetryOpts = {},
): AsyncGenerator<StreamEvent> {
  const maxAttempts = opts.maxAttempts ?? 3;
  const baseDelayMs = opts.baseDelayMs ?? 300;
  const factor = opts.factor ?? 2.5;
  const jitterMs = opts.jitterMs ?? 120;

  let lastErr: unknown = null;
  let response: Response | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      response = await fetch(url, init);
      if (!response.ok) {
        const msg = `HTTP ${response.status}: ${response.statusText}`;
        // 4xx is a client problem — don't retry.
        if (response.status >= 400 && response.status < 500) {
          throw new Error(msg);
        }
        lastErr = new Error(msg);
        response = null;
      } else if (!response.body) {
        lastErr = new Error("Response body is null — SSE not supported");
        response = null;
      } else {
        break; // connected
      }
    } catch (err) {
      lastErr = err;
      response = null;
    }

    if (attempt < maxAttempts) {
      const delay =
        baseDelayMs * Math.pow(factor, attempt - 1)
        + (Math.random() * 2 - 1) * jitterMs;
      const nextDelayMs = Math.max(0, Math.round(delay));
      yield {
        type: "stream.reconnecting",
        data: { attempt, nextDelayMs },
      };
      await new Promise((r) => setTimeout(r, nextDelayMs));
    }
  }

  if (!response || !response.body) {
    yield {
      type: "stream.dropped",
      data: {
        reason: lastErr instanceof Error ? lastErr.message : String(lastErr ?? "unknown"),
        recoverable: false,
      },
    };
    return;
  }

  const reader = response.body.getReader();
  yield* _readSseStreamSafe(reader);
}

// ---------------------------------------------------------------------------
// Internal SSE reader (shared by streamTurn and streamTurnWithContext)
// ---------------------------------------------------------------------------

async function _readNextChunk(
  reader: ReadableStreamDefaultReader<Uint8Array>,
): Promise<ReadableStreamReadResult<Uint8Array> | { error: unknown }> {
  try {
    return await reader.read();
  } catch (err) {
    return { error: err };
  }
}

async function* _readSseStreamSafe(
  reader: ReadableStreamDefaultReader<Uint8Array>,
): AsyncGenerator<StreamEvent> {
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let currentEventLines: string[] = [];

  try {
    while (true) {
      const chunk = await _readNextChunk(reader);
      if ("error" in chunk) {
        // Mid-stream network drop — surface gracefully. The chat UI shows a
        // "connection lost" toast; the user can re-send. Server-side, the
        // turn may still complete + persist independently.
        yield {
          type: "stream.dropped",
          data: {
            reason:
              chunk.error instanceof Error
                ? chunk.error.message
                : String(chunk.error ?? "stream read failed"),
            recoverable: false,
          },
        };
        return;
      }
      const { done, value } = chunk;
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
