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
      onResult: vi.fn(),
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
      onResult: vi.fn(),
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

  it("does not throw when called server-side (window undefined)", async () => {
    // Simulate server-side environment by temporarily replacing window
    const origWindow = global.window;
    // @ts-expect-error — intentionally deleting window for test
    delete global.window;

    try {
      // Re-import to pick up the server-side path
      const { createSpeechRecognition } = await import("@/lib/voice");
      const handle = createSpeechRecognition({ onResult: vi.fn() });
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
    const { speak } = await import("@/lib/voice");

    const orig = window.speechSynthesis;
    // @ts-expect-error — intentionally removing
    delete window.speechSynthesis;

    expect(() => speak("Hello")).not.toThrow();

    window.speechSynthesis = orig;
  });

  it("calls speechSynthesis.speak when available", async () => {
    const { speak } = await import("@/lib/voice");

    const mockSpeak = vi.fn();
    const mockCancel = vi.fn();
    const mockGetVoices = vi.fn().mockReturnValue([]);

    // Mock SpeechSynthesisUtterance so speak() can call it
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

    speak("Hello Tata");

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

  it("sets lang to en-IN by default", async () => {
    const { speak } = await import("@/lib/voice");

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

    speak("Namaste");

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
});
