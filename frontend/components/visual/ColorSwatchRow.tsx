"use client";

/**
 * ColorSwatchRow — 28px colored circles with selection ring.
 * UI.md §3.5: ColorSwatch component.
 *
 * Selected: 2px primary ring at 2px offset.
 */

import { cn } from "@/lib/cn";

interface ColorSwatchRowProps {
  colors: string[];   // hex values
  selected: string;
  onChange: (color: string) => void;
}

const COLOR_NAMES: Record<string, string> = {
  "#f7f7f7": "Pristine White",
  "#101820": "Daytona Grey",
  "#a00020": "Flame Red",
  "#1467b3": "Tata Blue",
};

export default function ColorSwatchRow({
  colors,
  selected,
  onChange,
}: ColorSwatchRowProps) {
  return (
    <div className="flex items-center gap-unit-sm" role="listbox" aria-label="Select colour">
      {colors.map((hex) => {
        const isSelected = hex === selected;
        const label = COLOR_NAMES[hex] ?? hex;
        return (
          <button
            key={hex}
            role="option"
            aria-selected={isSelected}
            aria-label={label}
            onClick={() => onChange(hex)}
            className={cn(
              "w-7 h-7 rounded-full transition-all duration-200",
              "focus-visible:outline-none",
              isSelected
                ? "ring-2 ring-primary ring-offset-2"
                : "ring-1 ring-outline-variant",
            )}
            style={{ backgroundColor: hex }}
          />
        );
      })}
    </div>
  );
}
