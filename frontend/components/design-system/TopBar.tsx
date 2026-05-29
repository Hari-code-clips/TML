"use client";

import type { ReactNode } from "react";
import { useState, useRef, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { useAuth } from "@/lib/auth";
import { usePlus } from "@/lib/usePlus";
import PersonaSwitcher from "@/components/admin/PersonaSwitcher";
import LanguagePicker from "@/components/design-system/LanguagePicker";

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
  { key: "dashboard" as const, label: "DASHBOARD", href: "/admin" },
  { key: "analytics" as const, label: "ANALYTICS", href: "/admin?tab=loop" },
  { key: "fleet" as const, label: "FLEET", href: "/admin?tab=proactive" },
];

const PLUS_TIER_STYLES: Record<string, string> = {
  silver: "text-[#C0C0C0] border-[#C0C0C0]/50",
  gold: "text-[#F0B100] border-[#F0B100]/50",
  platinum: "text-primary border-primary/50",
};

function AvatarDropdown() {
  const { customer, isAuthenticated, logout } = useAuth();
  const { tier: plusTier, isPlus } = usePlus();
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [open]);

  if (!isAuthenticated) {
    return (
      <Link
        href="/login"
        className="w-9 h-9 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
        aria-label="Sign in"
        data-testid="topbar-signin-link"
      >
        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
          account_circle
        </span>
      </Link>
    );
  }

  const initials = customer?.name
    ? customer.name
        .split(" ")
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "?";

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Account menu"
        aria-expanded={open}
        aria-haspopup="menu"
        data-testid="topbar-avatar-btn"
        className="w-9 h-9 flex items-center justify-center rounded-full bg-primary/20 text-primary font-mono font-bold text-sm hover:bg-primary/30 transition-colors"
      >
        {initials}
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-1 w-52 bg-surface-container border border-outline-variant rounded-xl shadow-xl z-50 overflow-hidden"
          role="menu"
          aria-label="Account menu"
        >
          <div className="px-4 py-3 border-b border-outline-variant">
            <p className="text-on-surface text-sm font-medium truncate" data-testid="topbar-customer-name">
              {customer?.name ?? "Customer"}
            </p>
            {customer?.role === "admin" && (
              <span className="font-mono text-[9px] text-primary uppercase tracking-widest">
                Admin
              </span>
            )}
            {isPlus && plusTier && (
              <span
                className={`font-mono text-[9px] uppercase tracking-widest border px-2 py-0.5 rounded-full mt-1 inline-block ${PLUS_TIER_STYLES[plusTier] ?? ""}`}
                data-testid="topbar-plus-badge"
              >
                PLUS {plusTier.toUpperCase()}
              </span>
            )}
          </div>
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false);
              void logout();
            }}
            data-testid="topbar-logout-btn"
            className="w-full text-left px-4 py-3 text-on-surface-variant text-sm hover:bg-surface-container-high hover:text-on-surface transition-colors flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[16px]">logout</span>
            Logout
          </button>
        </div>
      )}
    </div>
  );
}

export default function TopBar({
  rightSlot,
  className,
  adminNav = false,
  adminActiveLink = "dashboard",
}: TopBarProps) {
  const [wordmarkFailed, setWordmarkFailed] = useState(false);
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

        {/* Left: Wordmark with yellow underline. Falls back to a text wordmark
            if the Scene7 image fails to load (the CDN occasionally blocks
            cross-origin browsers even when the URL is HTTP 200 from curl). */}
        <Link href="/explore" aria-label="Tata Motors home" className="flex-shrink-0 flex flex-col items-start" data-testid="topbar-wordmark">
          {!wordmarkFailed ? (
            <Image
              src={WORDMARK_SRC}
              alt="Tata Motors"
              width={70}
              height={20}
              unoptimized
              priority
              className="object-contain"
              style={{ filter: "invert(1) brightness(2)" }}
              onError={() => setWordmarkFailed(true)}
            />
          ) : (
            <span className="font-display font-extrabold text-headline-sm text-on-surface tracking-tight">
              TATA MOTORS
            </span>
          )}
          {/* 2px tertiary (yellow) underline */}
          <span
            className="block w-full"
            style={{ height: "2px", backgroundColor: "#F0B100", marginTop: "2px", minWidth: "70px" }}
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

        {/* Right: Showcase + PersonaSwitcher + bell + avatar */}
        <div className="flex items-center gap-unit-sm">
          {/* Presenter-mode link — visible from every page that uses TopBar
              so the demo navigator is reachable through nav, not just the
              floating pill. */}
          <Link
            href="/showcase"
            aria-label="Open feature showcase"
            data-testid="topbar-showcase-link"
            className="hidden sm:flex items-center gap-1 px-unit-md py-[6px] rounded-full border border-primary/50 text-primary font-mono text-[10px] uppercase tracking-widest hover:bg-primary/10 transition-colors"
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              auto_awesome
            </span>
            Showcase
          </Link>
          <LanguagePicker />
          {rightSlot}
          <PersonaSwitcher />
          {/* Bell icon */}
          <button
            aria-label="Notifications"
            className="w-9 h-9 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              notifications
            </span>
          </button>
          {/* Auth-aware avatar */}
          <AvatarDropdown />
        </div>
      </div>
    </header>
  );
}
