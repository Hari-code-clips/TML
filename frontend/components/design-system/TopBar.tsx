import type { ReactNode } from "react";
import BrandStripe from "./BrandStripe";
import { cn } from "@/lib/cn";

interface TopBarProps {
  pageTitle: string;
  rightSlot?: ReactNode;
  className?: string;
}

export default function TopBar({
  pageTitle,
  rightSlot,
  className,
}: TopBarProps) {
  return (
    <header
      className={cn(
        "sticky top-0 z-50 h-16 w-full",
        "bg-surface border-b border-outline-variant",
        className,
      )}
    >
      <div className="max-w-container mx-auto h-full px-unit-lg flex items-center justify-between">
        {/* Left: wordmark + stripe + page title */}
        <div className="flex items-center gap-unit-sm">
          <span className="font-display font-extrabold text-primary text-headline-sm tracking-tight">
            TATA MOTORS
          </span>
          <BrandStripe />
          <span className="font-display font-extrabold text-primary-container text-headline-sm tracking-tight">
            {pageTitle}
          </span>
        </div>

        {/* Right: optional slot */}
        {rightSlot != null && (
          <div className="flex items-center gap-unit-sm">{rightSlot}</div>
        )}
      </div>
    </header>
  );
}
