/**
 * Browser voice helpers for the Tata Motors Sales Concierge.
 *
 * Input: browser SpeechRecognition (webkitSpeechRecognition / SpeechRecognition).
 * Output: browser SpeechSynthesisUtterance with en-IN voice preference.
 *
 * Both helpers degrade gracefully when the browser doesn't support the APIs.
 *
 * KEY DESIGN DECISION (continuous + buffer):
 *   The recognizer runs continuously and we accumulate every "final" segment
 *   into a single buffer. We DO NOT submit on the first isFinal — that cuts
 *   the user off mid-sentence the moment they pause for breath. Instead we
 *   submit only when:
 *     1. The user manually stops (clicks the mic button again), OR
 *     2. The user is silent for `silenceMs` after their last spoken segment
 *        (default 2500ms — long enough to swallow a normal breath).
 *   The interim transcript is also exposed live so the caller can render
 *   it in the chat input while the user is still talking.
 */

export type VoiceState = "idle" | "listening" | "processing";

// ---------------------------------------------------------------------------
// SpeechRecognition
// ---------------------------------------------------------------------------

export interface SpeechRecognitionHandle {
  /** Start the recognizer. Idempotent. */
  start: () => void;
  /** Manually stop and trigger onSubmit with the accumulated buffer. */
  stop: () => void;
  /** Stop without submitting (cancel). */
  cancel: () => void;
  /** True if the browser exposes a SpeechRecognition API at all. */
  supported: boolean;
}

export interface CreateSpeechRecognitionOpts {
  /**
   * Fires whenever the transcript changes (interim or final).
   * `transcript` is the full accumulated buffer + the latest interim slice
   * so the caller can render the in-progress text live.
   */
  onTranscriptUpdate?: (transcript: string, isInterim: boolean) => void;
  /**
   * Fires when the buffer is ready to submit:
   *  - user clicked stop, OR
   *  - silence threshold reached after a final segment.
   * `transcript` is the full accumulated final buffer (no interim text).
   */
  onSubmit: (transcript: string) => void;
  /** Fires on recognizer errors. */
  onError?: (err: Error) => void;
  /**
   * Milliseconds of silence after the latest final segment before auto-submit.
   * Default 2500ms. Set to 0 to disable auto-submit (manual stop only).
   */
  silenceMs?: number;
}

// Minimal shape of a SpeechRecognition result event
interface SrResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
}

interface SrErrorEvent {
  error?: string;
  message?: string;
}

export function createSpeechRecognition(
  opts: CreateSpeechRecognitionOpts,
): SpeechRecognitionHandle {
  // Guard: server-side or unsupported browser
  if (typeof window === "undefined") {
    return {
      start: () => {},
      stop: () => {},
      cancel: () => {},
      supported: false,
    };
  }

  const win = window as unknown as Record<string, unknown>;
  const SpeechRecognitionAPI = win.SpeechRecognition ?? win.webkitSpeechRecognition;

  if (!SpeechRecognitionAPI) {
    return {
      start: () => {},
      stop: () => {},
      cancel: () => {},
      supported: false,
    };
  }

  const silenceMs = opts.silenceMs ?? 2500;

  let isActive = false;
  let buffer = ""; // accumulated final segments, separated by spaces
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;

  const recognition = new (SpeechRecognitionAPI as new () => Record<string, unknown>)();
  recognition.lang = "en-IN";
  recognition.continuous = true; // ← key change: keep listening through pauses
  recognition.interimResults = true;

  function clearSilenceTimer() {
    if (silenceTimer !== null) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }
  }

  function scheduleAutoSubmit() {
    if (silenceMs <= 0) return;
    clearSilenceTimer();
    silenceTimer = setTimeout(() => {
      if (isActive && buffer.trim().length > 0) {
        finishAndSubmit(/* manual = */ false);
      }
    }, silenceMs);
  }

  function finishAndSubmit(manual: boolean) {
    clearSilenceTimer();
    const finalText = buffer.trim();
    isActive = false;
    try {
      (recognition.stop as () => void)();
    } catch {
      // already stopped — ignore
    }
    if (finalText.length > 0) {
      opts.onSubmit(finalText);
    } else if (manual) {
      // User stopped without saying anything — fire empty so caller can flip state.
      opts.onSubmit("");
    }
    buffer = "";
  }

  recognition.onresult = (event: SrResultEvent) => {
    // Re-build from resultIndex so we don't double-count interim updates.
    let interimSlice = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const text = result[0].transcript;
      if (result.isFinal) {
        // Append to the persistent buffer
        buffer = (buffer + " " + text).replace(/\s+/g, " ").trim();
        // Restart the silence timer — user paused after a complete segment
        scheduleAutoSubmit();
      } else {
        interimSlice = (interimSlice + " " + text).replace(/\s+/g, " ").trim();
      }
    }

    // Surface the live transcript: buffer + interim
    const live = (buffer + " " + interimSlice).replace(/\s+/g, " ").trim();
    opts.onTranscriptUpdate?.(live, interimSlice.length > 0);
  };

  recognition.onerror = (event: SrErrorEvent) => {
    const code = String(event.error ?? "");
    // "no-speech" fires when the user stayed silent during a continuous session — not a real error
    if (code === "no-speech" || code === "aborted") return;
    const msg = event.message ?? event.error ?? "SpeechRecognition error";
    opts.onError?.(new Error(String(msg)));
  };

  recognition.onend = () => {
    // If the API stopped on its own while we still want to be active, restart it.
    // (Some browsers — Chrome — stop continuous recognition after ~60s of silence.)
    if (isActive) {
      try {
        (recognition.start as () => void)();
      } catch {
        // already running — ignore
      }
    }
  };

  return {
    supported: true,
    start: () => {
      buffer = "";
      isActive = true;
      clearSilenceTimer();
      try {
        (recognition.start as () => void)();
      } catch {
        // Ignore "already started" errors
      }
    },
    stop: () => {
      // Manual stop: submit whatever's in the buffer
      finishAndSubmit(/* manual = */ true);
    },
    cancel: () => {
      // Cancel without submitting
      clearSilenceTimer();
      isActive = false;
      buffer = "";
      try {
        (recognition.stop as () => void)();
      } catch {
        // Ignore
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Speech synthesis
// ---------------------------------------------------------------------------

export function speak(text: string, opts?: { lang?: string }): void {
  if (
    typeof window === "undefined" ||
    !window.speechSynthesis ||
    typeof SpeechSynthesisUtterance === "undefined"
  )
    return;

  // Cancel any ongoing speech
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = opts?.lang ?? "en-IN";
  utterance.rate = 1.0;
  utterance.pitch = 1.0;

  // Prefer an en-IN voice if available
  const voices = window.speechSynthesis.getVoices();
  const indiaVoice = voices.find((v) => v.lang.startsWith("en-IN"));
  if (indiaVoice) utterance.voice = indiaVoice;

  window.speechSynthesis.speak(utterance);
}
