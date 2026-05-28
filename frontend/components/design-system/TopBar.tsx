import type { ReactNode } from "react";
import Image from "next/image";
import BrandStripe from "./BrandStripe";
import TabNav from "./TabNav";
import { cn } from "@/lib/cn";

// Official Tata Motors wordmark URLs from Scene7 CDN (design doc §5.1)
const WORDMARK_ICE = "https://s7ap1.scene7.com/is/image/tatamotors/logo-new-black?$HL-50-33-D$";
const WORDMARK_EV = "https://s7ap1.scene7.com/is/image/tatapassenger/tata-ev-logo-70x40-black";

interface TopBarProps {
  pageTitle: string;
  rightSlot?: ReactNode;
  className?: string;
  /** When true, shows the EV wordmark instead of the standard ICE wordmark. */
  evTheme?: boolean;
  /** When true, renders the TabNav below the brand strip. */
  showTabs?: boolean;
  /** Current lifecycle stage for the stage-dot on TabNav. */
  currentStage?: string;
  /** When true, unlocks My Vehicle + Service tabs. */
  isOwner?: boolean;
}

export default function TopBar({
  pageTitle,
  rightSlot,
  className,
  evTheme = false,
  showTabs = false,
  currentStage,
  isOwner = false,
}: TopBarProps) {
  const wordmarkSrc = evTheme ? WORDMARK_EV : WORDMARK_ICE;
  const wordmarkAlt = evTheme ? "Tata EV" : "Tata Motors";
  // EV logo: 70x40 as specified in the asset name. ICE logo: 50x33.
  const wordmarkWidth = evTheme ? 70 : 50;
  const wordmarkHeight = evTheme ? 40 : 33;

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full",
        "bg-surface border-b border-outline-variant",
        className,
      )}
      data-testid="top-bar"
    >
      {/* Brand strip */}
      <div className="h-16 max-w-container mx-auto px-unit-lg flex items-center justify-between">
        {/* Left: wordmark + stripe + page title */}
        <div className="flex items-center gap-unit-sm">
          <Image
            src={wordmarkSrc}
            alt={wordmarkAlt}
            width={wordmarkWidth}
            height={wordmarkHeight}
            unoptimized
            priority
            className="object-contain"
          />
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

      {/* Tab navigation — rendered below the brand strip */}
      {showTabs && (
        <TabNav currentStage={currentStage} isOwner={isOwner} />
      )}
    </header>
  );
}
