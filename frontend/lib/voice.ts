/**
 * Browser voice helpers for the Tata Motors Sales Concierge.
 *
 * Input: browser SpeechRecognition (webkitSpeechRecognition / SpeechRecognition).
 * Output: browser SpeechSynthesisUtterance with en-IN voice preference.
 *
 * Both helpers degrade gracefully when the browser doesn't support the APIs.
 */

export type VoiceState = "idle" | "listening" | "processing";

// ---------------------------------------------------------------------------
// SpeechRecognition
// ---------------------------------------------------------------------------

export interface SpeechRecognitionHandle {
  start: () => void;
  stop: () => void;
  supported: boolean;
}

export interface CreateSpeechRecognitionOpts {
  onResult: (text: string, isFinal: boolean) => void;
  onError?: (err: Error) => void;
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
    return { start: () => {}, stop: () => {}, supported: false };
  }

  // Try both standard and webkit-prefixed
  const win = window as unknown as Record<string, unknown>;
  const SpeechRecognitionAPI = win.SpeechRecognition ?? win.webkitSpeechRecognition;

  if (!SpeechRecognitionAPI) {
    return { start: () => {}, stop: () => {}, supported: false };
  }

  const recognition = new (SpeechRecognitionAPI as new () => Record<string, unknown>)();
  recognition.lang = "en-IN";
  recognition.continuous = false;
  recognition.interimResults = true;

  recognition.onresult = (event: SrResultEvent) => {
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      opts.onResult(result[0].transcript, result.isFinal);
    }
  };

  recognition.onerror = (event: SrErrorEvent) => {
    const msg = event.message ?? event.error ?? "SpeechRecognition error";
    opts.onError?.(new Error(String(msg)));
  };

  return {
    supported: true,
    start: () => {
      try {
        (recognition.start as () => void)();
      } catch {
        // Ignore "already started" errors
      }
    },
    stop: () => {
      try {
        (recognition.stop as () => void)();
      } catch {
        // Ignore "not started" errors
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
