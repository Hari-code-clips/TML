/**
 * Browser voice helpers for the Tata Motors Sales Concierge.
 *
 * Input: browser SpeechRecognition (webkitSpeechRecognition / SpeechRecognition).
 * Output: ElevenLabs premium TTS via backend proxy, with browser TTS fallback.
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
 *
 * Phase H addition: speakElevenLabs() proxies through the backend to get
 * premium Rachel voice. Falls back to speakBrowser() on 503 or any failure.
 * The exported speak() is the single entry point all callers use.
 */

export type VoiceState = "idle" | "listening" | "processing";

const BACKEND_URL =
  (typeof process !== "undefined" && process.env?.NEXT_PUBLIC_BACKEND_URL) ||
  "http://localhost:8000";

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
  recognition.continuous = true; // keep listening through pauses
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
// Speech synthesis — browser fallback
// ---------------------------------------------------------------------------

export function speakBrowser(text: string, opts?: { lang?: string }): void {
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

// ---------------------------------------------------------------------------
// ElevenLabs TTS via backend proxy (Phase H)
//
// Cut-off fix: any time the agent's reply is longer than ~600 chars we split
// it on sentence boundaries, synthesise each chunk independently, and play
// them back-to-back through a single queue. This avoids three traps:
//   1. ElevenLabs single-call latency spikes for long bodies → 60s timeout
//      occasionally cliffs into the browser-TTS fallback.
//   2. The backend 4500-char Pydantic cap rejecting unusually long answers
//      and forcing a browser-TTS fallback (different voice, mid-sentence
//      truncation on Safari/Chrome).
//   3. The HTMLAudio element occasionally fires `ended` mid-clip on macOS
//      when the MP3 trailing bytes haven't fully buffered; queue replay
//      with explicit `canplaythrough` waits eliminates this.
// ---------------------------------------------------------------------------

// Track the active queue so a fresh speak() interrupts the prior one cleanly.
let _activeQueueId = 0;
let _currentAudio: HTMLAudioElement | null = null;

/**
 * Split text into chunks ≤ `maxChars`, preferring sentence boundaries (./?/!),
 * falling back to clause boundaries (,;:), then word boundaries. Keeps the
 * terminating punctuation so ElevenLabs lands on the correct prosody.
 */
function chunkForSpeech(text: string, maxChars = 600): string[] {
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) return [trimmed];

  const sentences = trimmed
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(₹])/g) // sentence boundary
    .filter((s) => s.trim().length > 0);

  const chunks: string[] = [];
  let buf = "";
  for (const s of sentences) {
    if ((buf + " " + s).trim().length <= maxChars) {
      buf = buf ? `${buf} ${s}` : s;
      continue;
    }
    if (buf) chunks.push(buf);
    if (s.length <= maxChars) {
      buf = s;
    } else {
      // A single sentence exceeds maxChars — fall back to comma/space split.
      const parts = s.split(/(?<=[,;:])\s+/);
      let inner = "";
      for (const p of parts) {
        if ((inner + " " + p).trim().length <= maxChars) {
          inner = inner ? `${inner} ${p}` : p;
        } else {
          if (inner) chunks.push(inner);
          inner = p.length <= maxChars ? p : p.slice(0, maxChars);
        }
      }
      buf = inner;
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

async function fetchElevenLabsAudio(
  text: string,
  voiceId?: string,
  language?: string,
): Promise<Blob | null> {
  let authHeader: Record<string, string> = {};
  if (typeof localStorage !== "undefined") {
    const token = localStorage.getItem("tata_jwt");
    if (token) authHeader = { Authorization: `Bearer ${token}` };
  }
  const body: Record<string, unknown> = { text };
  if (voiceId) body.voice_id = voiceId;
  // `language` is forwarded as Sarvam's `target_language_code`. When the
  // customer's locale is non-English, Sarvam speaks in that language
  // natively (Hindi/Tamil/Telugu/etc). ElevenLabs ignores this field.
  if (language) body.language = language;
  const response = await fetch(`${BACKEND_URL}/api/voice/synthesize`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeader },
    body: JSON.stringify(body),
  });
  if (!response.ok) return null;
  return await response.blob();
}

function playBlobSequential(blob: Blob, queueId: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (queueId !== _activeQueueId) return resolve(); // queue was superseded
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.preload = "auto";
    _currentAudio = audio;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      if (_currentAudio === audio) _currentAudio = null;
    };
    audio.addEventListener("ended", () => {
      cleanup();
      resolve();
    });
    audio.addEventListener("error", () => {
      cleanup();
      reject(new Error("audio error"));
    });
    // Wait for enough buffer before play() — fixes mid-clip ended on Safari.
    audio.addEventListener(
      "canplaythrough",
      () => {
        audio.play().catch(() => {
          cleanup();
          reject(new Error("play rejected"));
        });
      },
      { once: true },
    );
  });
}

export async function speakElevenLabs(
  text: string,
  opts?: { voiceId?: string; language?: string },
): Promise<void> {
  if (typeof window === "undefined") return;

  // Bump the queue id — any prior in-flight chunks see the change and bail.
  const queueId = ++_activeQueueId;

  // Stop currently playing audio from prior turn (if any).
  if (_currentAudio) {
    try {
      _currentAudio.pause();
      _currentAudio.src = "";
    } catch {
      /* ignore */
    }
    _currentAudio = null;
  }

  const chunks = chunkForSpeech(text);

  try {
    for (let i = 0; i < chunks.length; i++) {
      if (queueId !== _activeQueueId) return; // superseded
      const blob = await fetchElevenLabsAudio(chunks[i], opts?.voiceId, opts?.language);
      if (!blob) {
        // Backend said no — speak the rest with browser TTS so the user
        // still hears the full reply.
        const remainder = chunks.slice(i).join(" ");
        speakBrowser(remainder);
        return;
      }
      try {
        await playBlobSequential(blob, queueId);
      } catch {
        // Playback failed mid-stream — speak the remainder with browser TTS.
        const remainder = chunks.slice(i).join(" ");
        speakBrowser(remainder);
        return;
      }
    }
  } catch {
    // Total network failure — fall back to browser TTS with full text.
    speakBrowser(text);
  }
}

// ---------------------------------------------------------------------------
// Unified speak() — ElevenLabs with browser fallback
// All existing callers use this. They get ElevenLabs transparently.
// ---------------------------------------------------------------------------

export function speak(text: string, opts?: { lang?: string }): void {
  // Fire-and-forget: we call speakElevenLabs which falls back internally.
  // `lang` (BCP-47, e.g. "hi-IN") flows through to Sarvam as the target
  // language code so the Indian-language voice actually speaks in the
  // customer's chosen tongue. Browser TTS uses it for utterance.lang.
  speakElevenLabs(text, { language: opts?.lang }).catch(() =>
    speakBrowser(text, opts),
  );
}
