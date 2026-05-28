"use client";

/**
 * VariantPicker — pill list of model variants.
 * UI.md §3.5: Pill component.
 *
 * Unselected: 1px outline-variant border, transparent bg.
 * Selected:   primary-container bg, on-primary-container text.
 */

import { cn } from "@/lib/cn";

interface VariantPickerProps {
  variants: string[];
  selected: string;
  onChange: (variant: string) => void;
}

export default function VariantPicker({
  variants,
  selected,
  onChange,
}: VariantPickerProps) {
  return (
    <div className="flex flex-wrap gap-unit-sm" role="listbox" aria-label="Select variant">
      {variants.map((v) => {
        const isSelected = v === selected;
        return (
          <button
            key={v}
            role="option"
            aria-selected={isSelected}
            onClick={() => onChange(v)}
            className={cn(
              "px-unit-sm py-unit-xs rounded font-body text-body-sm",
              "transition-all duration-200",
              "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 outline-none",
              isSelected
                ? "bg-primary-container text-on-primary-container"
                : "border border-outline-variant text-on-surface bg-transparent hover:bg-surface-container",
            )}
          >
            {v}
          </button>
        );
      })}
    </div>
  );
}
