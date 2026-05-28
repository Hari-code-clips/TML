"use client";

/**
 * ChatInput — pill-shaped text input for the conversation surface.
 * UI.md §3.2.
 *
 * - Pill-shaped (rounded-full), bg-surface-container-low, 1px border-outline-variant.
 * - Paperclip icon left (inert for M4), text input center, send icon right.
 * - Enter submits; Shift+Enter adds a newline.
 * - Send button disabled until text has content.
 */

import { useState, useRef, useCallback } from "react";
import MaterialIcon from "@/components/design-system/MaterialIcon";
import { cn } from "@/lib/cn";

interface ChatInputProps {
  onSubmit: (text: string) => void;
  disabled?: boolean;
  placeholder?: string;
  /** Live transcript while the user is speaking — rendered as a hint band above the input. */
  liveTranscript?: string;
}

export default function ChatInput({
  onSubmit,
  disabled = false,
  placeholder = "Ask me anything about Tata vehicles…",
  liveTranscript,
}: ChatInputProps) {
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSubmit = useCallback(() => {
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onSubmit(trimmed);
    setValue("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  }, [value, disabled, onSubmit]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setValue(e.target.value);
      // Auto-resize textarea
      const el = e.target;
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    },
    [],
  );

  const canSubmit = value.trim().length > 0 && !disabled;
  const showLive = !!liveTranscript && liveTranscript.length > 0;

  return (
    <div className="flex flex-col gap-unit-xs">
      {/* Live voice transcript hint — rendered above the input while speaking. */}
      {showLive && (
        <div
          role="status"
          aria-live="polite"
          data-testid="live-transcript"
          className={cn(
            "rounded-md px-unit-md py-unit-sm",
            "bg-primary-container text-on-primary-container",
            "border border-primary",
            "font-body text-body-sm leading-snug",
          )}
        >
          <span className="font-mono text-label-mono uppercase tracking-wider opacity-70 mr-2">
            Listening…
          </span>
          {liveTranscript}
        </div>
      )}
    <div
      className={cn(
        "flex items-end gap-unit-sm rounded-full px-unit-md py-unit-sm",
        "bg-surface-container-low border border-outline-variant",
        "transition-colors duration-200",
        disabled && "opacity-60",
      )}
    >
      {/* Paperclip — inert for M4 */}
      <button
        type="button"
        aria-label="Attach file (not available)"
        disabled
        className="text-on-surface-variant opacity-40 cursor-not-allowed shrink-0 mb-[2px]"
        tabIndex={-1}
      >
        <MaterialIcon name="attach_file" className="text-[20px]" />
      </button>

      {/* Text input */}
      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        placeholder={placeholder}
        rows={1}
        className={cn(
          "flex-1 resize-none bg-transparent outline-none",
          "font-body text-body-md text-on-surface",
          "placeholder:text-on-surface-variant",
          "leading-[1.5] max-h-[120px] overflow-y-auto",
        )}
        aria-label="Type your message"
        aria-disabled={disabled}
      />

      {/* Send button */}
      <button
        type="button"
        onClick={handleSubmit}
        disabled={!canSubmit}
        aria-label="Send message"
        className={cn(
          "shrink-0 w-8 h-8 rounded-full flex items-center justify-center",
          "transition-all duration-200",
          "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 outline-none",
          canSubmit
            ? "bg-primary text-on-primary hover:bg-primary-container"
            : "bg-surface-container text-on-surface-variant cursor-not-allowed",
        )}
      >
        <MaterialIcon name="send" className="text-[18px]" />
      </button>
    </div>
    </div>
  );
}
