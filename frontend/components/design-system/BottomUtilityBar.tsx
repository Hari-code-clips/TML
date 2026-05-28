"use client";

/**
 * BottomUtilityBar — fixed 56px bottom bar for all customer routes.
 * 4 icon buttons: Mic · Info · Library · History
 * Active item: text-primary (cyan). Inactive: text-on-surface-variant.
 * The Mic button opens the Concierge drawer in voice-listening mode.
 */

import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

interface BottomUtilityBarProps {
  /** Called when the mic button is pressed — parent triggers voice. */
  onMicPress?: () => void;
  /** Called when the chat icon is pressed — parent opens drawer. */
  onChatPress?: () => void;
}

const ITEMS = [
  { key: "mic",           icon: "mic",           label: "Mic"     },
  { key: "info",          icon: "info",           label: "Info"    },
  { key: "library",       icon: "library_books",  label: "Library" },
  { key: "history",       icon: "history",        label: "History" },
] as const;

type ItemKey = (typeof ITEMS)[number]["key"];

function useActiveItem(): ItemKey {
  const pathname = usePathname();
  if (pathname.startsWith("/service")) return "history";
  if (pathname.startsWith("/my-vehicle")) return "library";
  if (pathname.startsWith("/explore")) return "info";
  return "mic";
}

export default function BottomUtilityBar({
  onMicPress,
  onChatPress,
}: BottomUtilityBarProps) {
  const activeKey = useActiveItem();

  function handleClick(key: ItemKey) {
    if (key === "mic" && onMicPress) {
      onMicPress();
    } else if (onChatPress) {
      onChatPress();
    }
  }

  return (
    <nav
      className={cn(
        "fixed bottom-0 left-0 right-0 z-40",
        "bg-surface-container-lowest/95 backdrop-blur-sm",
        "border-t border-outline-variant/40",
        "h-14 flex items-center",
      )}
      aria-label="Utility navigation"
      data-testid="bottom-utility-bar"
    >
      <div className="w-full flex items-center justify-around px-unit-md">
        {ITEMS.map((item) => {
          const isActive = item.key === activeKey;
          return (
            <button
              key={item.key}
              aria-label={item.label}
              onClick={() => handleClick(item.key)}
              className={cn(
                "flex flex-col items-center gap-[2px] px-unit-md py-unit-xs rounded-lg transition-colors",
                isActive
                  ? "text-primary"
                  : "text-on-surface-variant hover:text-on-surface",
              )}
              data-testid={`bottom-bar-${item.key}`}
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                {item.icon}
              </span>
              <span className="text-[10px] font-mono tracking-wider uppercase leading-none">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
