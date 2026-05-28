/**
 * Voice helpers tests.
 * Verifies that createSpeechRecognition and speak degrade gracefully
 * when the browser APIs are absent.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function withWindow(extra: Record<string, unknown>, fn: () => void) {
  const saved: Record<string, unknown> = {};
  for (const key of Object.keys(extra)) {
    saved[key] = (global as Record<string, unknown>)[key];
    (global as Record<string, unknown>)[key] = extra[key];
  }
  try {
    fn();
  } finally {
    for (const key of Object.keys(extra)) {
      (global as Record<string, unknown>)[key] = saved[key];
    }
  }
}

// ---------------------------------------------------------------------------
// createSpeechRecognition
// ---------------------------------------------------------------------------

describe("createSpeechRecognition", () => {
  it("returns supported=false when SpeechRecognition is absent", async () => {
    const { createSpeechRecognition } = await import("@/lib/voice");

    // Ensure no SpeechRecognition APIs are present
    const origSR = (window as Record<string, unknown>).SpeechRecognition;
    const origWSR = (window as Record<string, unknown>).webkitSpeechRecognition;
    delete (window as Record<string, unknown>).SpeechRecognition;
    delete (window as Record<string, unknown>).webkitSpeechRecognition;

    const handle = createSpeechRecognition({
      onSubmit: vi.fn(),
      onError: vi.fn(),
    });

    expect(handle.supported).toBe(false);
    expect(() => handle.start()).not.toThrow();
    expect(() => handle.stop()).not.toThrow();

    // Restore
    if (origSR !== undefined) {
      (window as Record<string, unknown>).SpeechRecognition = origSR;
    }
    if (origWSR !== undefined) {
      (window as Record<string, unknown>).webkitSpeechRecognition = origWSR;
    }
  });

  it("returns supported=true when webkitSpeechRecognition is available", async () => {
    const { createSpeechRecognition } = await import("@/lib/voice");

    // Mock webkitSpeechRecognition
    const mockRecognition = {
      start: vi.fn(),
      stop: vi.fn(),
      lang: "",
      continuous: false,
      interimResults: false,
      onresult: null,
      onerror: null,
    };
    const MockConstructor = vi.fn().mockReturnValue(mockRecognition);

    const origSR = (window as Record<string, unknown>).SpeechRecognition;
    const origWSR = (window as Record<string, unknown>).webkitSpeechRecognition;
    delete (window as Record<string, unknown>).SpeechRecognition;
    (window as Record<string, unknown>).webkitSpeechRecognition = MockConstructor;

    const handle = createSpeechRecognition({
      onSubmit: vi.fn(),
      onError: vi.fn(),
    });

    expect(handle.supported).toBe(true);
    handle.start();
    expect(mockRecognition.start).toHaveBeenCalledOnce();
    handle.stop();
    expect(mockRecognition.stop).toHaveBeenCalledOnce();

    // Restore
    if (origSR !== undefined) {
      (window as Record<string, unknown>).SpeechRecognition = origSR;
    }
    if (origWSR !== undefined) {
      (window as Record<string, unknown>).webkitSpeechRecognition = origWSR;
    } else {
      delete (window as Record<string, unknown>).webkitSpeechRecognition;
    }
  });

  it("accumulates final segments and submits only on manual stop", async () => {
    const { createSpeechRecognition } = await import("@/lib/voice");

    const mockRecognition: Record<string, unknown> = {
      start: vi.fn(),
      stop: vi.fn(),
      lang: "",
      continuous: false,
      interimResults: false,
      onresult: null,
      onerror: null,
      onend: null,
    };
    const MockConstructor = vi.fn().mockReturnValue(mockRecognition);

    const origSR = (window as Record<string, unknown>).SpeechRecognition;
    const origWSR = (window as Record<string, unknown>).webkitSpeechRecognition;
    delete (window as Record<string, unknown>).SpeechRecognition;
    (window as Record<string, unknown>).webkitSpeechRecognition = MockConstructor;

    const onSubmit = vi.fn();
    const onTranscriptUpdate = vi.fn();
    const handle = createSpeechRecognition({
      onSubmit,
      onTranscriptUpdate,
      silenceMs: 0, // disable auto-submit so we test manual flow
    });

    expect(handle.supported).toBe(true);
    // continuous and interimResults must be enabled
    expect(mockRecognition.continuous).toBe(true);
    expect(mockRecognition.interimResults).toBe(true);

    handle.start();

    // Simulate two final segments + an interim — onSubmit should NOT fire yet
    const fakeOnResult = mockRecognition.onresult as (e: {
      resultIndex: number;
      results: { isFinal: boolean; 0: { transcript: string } }[];
    }) => void;

    fakeOnResult({
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "I want to know" } }],
    });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onTranscriptUpdate).toHaveBeenCalled();

    fakeOnResult({
      resultIndex: 0,
      results: [
        { isFinal: true, 0: { transcript: "I want to know" } },
        { isFinal: true, 0: { transcript: "the on-road price in Bangalore" } },
      ],
    });
    expect(onSubmit).not.toHaveBeenCalled();

    // User clicks stop -> onSubmit fires with the accumulated buffer
    handle.stop();
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(onSubmit.mock.calls[0][0]).toContain("on-road price");
    expect(onSubmit.mock.calls[0][0]).toContain("I want to know");

    if (origSR !== undefined) {
      (window as Record<string, unknown>).SpeechRecognition = origSR;
    }
    if (origWSR !== undefined) {
      (window as Record<string, unknown>).webkitSpeechRecognition = origWSR;
    } else {
      delete (window as Record<string, unknown>).webkitSpeechRecognition;
    }
  });

  it("auto-submits after silenceMs of silence following a final segment", async () => {
    vi.useFakeTimers();
    try {
      const { createSpeechRecognition } = await import("@/lib/voice");

      const mockRecognition: Record<string, unknown> = {
        start: vi.fn(),
        stop: vi.fn(),
        lang: "",
        continuous: false,
        interimResults: false,
        onresult: null,
        onerror: null,
        onend: null,
      };
      const MockConstructor = vi.fn().mockReturnValue(mockRecognition);

      const origWSR = (window as Record<string, unknown>).webkitSpeechRecognition;
      (window as Record<string, unknown>).webkitSpeechRecognition = MockConstructor;

      const onSubmit = vi.fn();
      const handle = createSpeechRecognition({
        onSubmit,
        silenceMs: 1500,
      });
      handle.start();

      (mockRecognition.onresult as (e: {
        resultIndex: number;
        results: { isFinal: boolean; 0: { transcript: string } }[];
      }) => void)({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: "show me the Nexon" } }],
      });

      expect(onSubmit).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1499);
      expect(onSubmit).not.toHaveBeenCalled();
      vi.advanceTimersByTime(2);
      expect(onSubmit).toHaveBeenCalledOnce();
      expect(onSubmit.mock.calls[0][0]).toBe("show me the Nexon");

      if (origWSR !== undefined) {
        (window as Record<string, unknown>).webkitSpeechRecognition = origWSR;
      } else {
        delete (window as Record<string, unknown>).webkitSpeechRecognition;
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("cancel() stops without submitting", async () => {
    const { createSpeechRecognition } = await import("@/lib/voice");

    const mockRecognition: Record<string, unknown> = {
      start: vi.fn(),
      stop: vi.fn(),
      lang: "",
      continuous: false,
      interimResults: false,
      onresult: null,
      onerror: null,
      onend: null,
    };
    const MockConstructor = vi.fn().mockReturnValue(mockRecognition);

    const origWSR = (window as Record<string, unknown>).webkitSpeechRecognition;
    (window as Record<string, unknown>).webkitSpeechRecognition = MockConstructor;

    const onSubmit = vi.fn();
    const handle = createSpeechRecognition({ onSubmit, silenceMs: 0 });
    handle.start();

    (mockRecognition.onresult as (e: {
      resultIndex: number;
      results: { isFinal: boolean; 0: { transcript: string } }[];
    }) => void)({
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "never mind" } }],
    });

    handle.cancel();
    expect(onSubmit).not.toHaveBeenCalled();

    if (origWSR !== undefined) {
      (window as Record<string, unknown>).webkitSpeechRecognition = origWSR;
    } else {
      delete (window as Record<string, unknown>).webkitSpeechRecognition;
    }
  });

  it("does not throw when called server-side (window undefined)", async () => {
    // Simulate server-side environment by temporarily replacing window
    const origWindow = global.window;
    // @ts-expect-error — intentionally deleting window for test
    delete global.window;

    try {
      // Re-import to pick up the server-side path
      const { createSpeechRecognition } = await import("@/lib/voice");
      const handle = createSpeechRecognition({ onSubmit: vi.fn() });
      expect(handle.supported).toBe(false);
      expect(() => handle.start()).not.toThrow();
    } finally {
      global.window = origWindow;
    }
  });
});

// ---------------------------------------------------------------------------
// speak
// ---------------------------------------------------------------------------

describe("speak", () => {
  it("does not throw when speechSynthesis is absent", async () => {
    // speakBrowser degrades gracefully with no speechSynthesis
    const { speakBrowser } = await import("@/lib/voice");

    const orig = window.speechSynthesis;
    // @ts-expect-error — intentionally removing
    delete window.speechSynthesis;

    expect(() => speakBrowser("Hello")).not.toThrow();

    window.speechSynthesis = orig;
  });

  it("calls speechSynthesis.speak when available (speakBrowser)", async () => {
    const { speakBrowser } = await import("@/lib/voice");

    const mockSpeak = vi.fn();
    const mockCancel = vi.fn();
    const mockGetVoices = vi.fn().mockReturnValue([]);

    // Mock SpeechSynthesisUtterance so speakBrowser() can call it
    const MockUtterance = vi.fn().mockImplementation((text: string) => ({
      text,
      lang: "en-IN",
      rate: 1.0,
      pitch: 1.0,
      voice: null,
    }));
    const origUtt = (global as Record<string, unknown>).SpeechSynthesisUtterance;
    (global as Record<string, unknown>).SpeechSynthesisUtterance = MockUtterance;

    const origSS = window.speechSynthesis;
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        speak: mockSpeak,
        cancel: mockCancel,
        getVoices: mockGetVoices,
      },
      configurable: true,
      writable: true,
    });

    speakBrowser("Hello Tata");

    expect(mockCancel).toHaveBeenCalledOnce();
    expect(mockSpeak).toHaveBeenCalledOnce();
    expect(MockUtterance).toHaveBeenCalledWith("Hello Tata");

    // Restore
    (global as Record<string, unknown>).SpeechSynthesisUtterance = origUtt;
    Object.defineProperty(window, "speechSynthesis", {
      value: origSS,
      configurable: true,
      writable: true,
    });
  });

  it("speakBrowser sets lang to en-IN by default", async () => {
    const { speakBrowser } = await import("@/lib/voice");

    let capturedUtterance: { text: string; lang: string } | null = null;

    // Mock SpeechSynthesisUtterance
    const MockUtterance = vi.fn().mockImplementation((text: string) => {
      const obj = { text, lang: "en-IN", rate: 1.0, pitch: 1.0, voice: null };
      capturedUtterance = obj;
      return obj;
    });
    const origUtt = (global as Record<string, unknown>).SpeechSynthesisUtterance;
    (global as Record<string, unknown>).SpeechSynthesisUtterance = MockUtterance;

    const origSS = window.speechSynthesis;
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        speak: vi.fn(),
        cancel: vi.fn(),
        getVoices: vi.fn().mockReturnValue([]),
      },
      configurable: true,
      writable: true,
    });

    speakBrowser("Namaste");

    expect(capturedUtterance).not.toBeNull();
    expect(capturedUtterance!.lang).toBe("en-IN");

    // Restore
    (global as Record<string, unknown>).SpeechSynthesisUtterance = origUtt;
    Object.defineProperty(window, "speechSynthesis", {
      value: origSS,
      configurable: true,
      writable: true,
    });
  });

  it("speak() is exported and doesn't throw (fire-and-forget)", async () => {
    // speak() is the unified entry point that tries ElevenLabs then falls back
    // It fires async — we just verify it doesn't throw synchronously
    const { speak } = await import("@/lib/voice");

    const origFetch = global.fetch;
    // Mock fetch to return 503 so ElevenLabs path falls back to browser
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 503 }) as typeof fetch;

    expect(() => speak("Hello")).not.toThrow();

    // Restore
    global.fetch = origFetch;
  });
});
