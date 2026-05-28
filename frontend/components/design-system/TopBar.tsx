import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";

// Official Tata Motors wordmark from Scene7 CDN — white via CSS filter
const WORDMARK_SRC =
  "https://s7ap1.scene7.com/is/image/tatamotors/logo-new-black?$HL-50-33-D$";

interface TopBarProps {
  /** Optional right-side slot (e.g. extra icons on admin). */
  rightSlot?: ReactNode;
  className?: string;
  /** When true, renders DASHBOARD / ANALYTICS / FLEET admin nav links. */
  adminNav?: boolean;
  /** Which admin nav link is active ("dashboard" | "analytics" | "fleet"). */
  adminActiveLink?: "dashboard" | "analytics" | "fleet";
  /** @deprecated — kept for backward compat, ignored (whole app is dark now). */
  evTheme?: boolean;
  /** @deprecated — kept for backward compat, ignored. */
  pageTitle?: string;
  /** @deprecated — kept for backward compat, ignored. */
  showTabs?: boolean;
  /** @deprecated — kept for backward compat, ignored. */
  currentStage?: string;
  /** @deprecated — kept for backward compat, ignored. */
  isOwner?: boolean;
}

const ADMIN_LINKS = [
  { key: "dashboard" as const, label: "DASHBOARD", href: "/admin?admin=true" },
  { key: "analytics" as const, label: "ANALYTICS", href: "/admin?admin=true&tab=loop" },
  { key: "fleet" as const, label: "FLEET", href: "/admin?admin=true&tab=proactive" },
];

export default function TopBar({
  rightSlot,
  className,
  adminNav = false,
  adminActiveLink = "dashboard",
}: TopBarProps) {
  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full",
        "bg-surface-container-lowest/95 backdrop-blur-sm",
        "border-b border-outline-variant/40",
        className,
      )}
      data-testid="top-bar"
      style={{ height: "56px" }}
    >
      <div className="h-full max-w-screen-2xl mx-auto px-unit-lg flex items-center justify-between gap-unit-md">

        {/* Left: Wordmark with yellow underline */}
        <Link href="/explore" aria-label="Tata Motors home" className="flex-shrink-0 flex flex-col items-start">
          <Image
            src={WORDMARK_SRC}
            alt="Tata Motors"
            width={50}
            height={33}
            unoptimized
            priority
            className="object-contain"
            style={{ filter: "invert(1) brightness(2)" }}
          />
          {/* 2px tertiary (yellow) underline spanning full wordmark width */}
          <span
            className="block w-full"
            style={{ height: "2px", backgroundColor: "#F0B100", marginTop: "1px" }}
            aria-hidden="true"
          />
        </Link>

        {/* Center: Admin nav links (only on /admin) */}
        {adminNav && (
          <nav className="flex items-center gap-unit-lg" aria-label="Admin navigation">
            {ADMIN_LINKS.map((link) => {
              const isActive = link.key === adminActiveLink;
              return (
                <Link
                  key={link.key}
                  href={link.href}
                  className={cn(
                    "font-mono text-label-mono tracking-widest pb-[2px] transition-colors",
                    isActive
                      ? "text-primary border-b-2 border-primary"
                      : "text-on-surface-variant hover:text-on-surface",
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        )}

        {/* Right: icons */}
        <div className="flex items-center gap-unit-sm">
          {rightSlot}
          {/* Bell icon */}
          <button
            aria-label="Notifications"
            className="w-9 h-9 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              notifications
            </span>
          </button>
          {/* Avatar */}
          <button
            aria-label="Account"
            className="w-9 h-9 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              account_circle
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
