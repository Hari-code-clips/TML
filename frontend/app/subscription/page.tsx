"use client";

/**
 * /subscription — Safari Dark Edition subscription quote.
 * Two-column: left hero, right quote card.
 * Matches screenshot 11.19.03.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import TopBar from "@/components/design-system/TopBar";
import BottomUtilityBar from "@/components/design-system/BottomUtilityBar";
import { createSession } from "@/lib/api";
import { useConversationStore } from "@/lib/store";
import { useTurnStream } from "@/lib/useTurnStream";
import { cn } from "@/lib/cn";

// Scene7 Safari Dark Edition image
const SAFARI_IMAGE =
  "https://s7ap1.scene7.com/is/image/tatamotors/safari-dark-edition-01?$T1x1-L$&fmt=webp";

const TENURES = [
  { key: 24, label: "24 Months", price: 54999 },
  { key: 36, label: "36 Months", price: 49999 },
  { key: 48, label: "48 Months", price: 45999 },
];

const VARIANTS = [
  { key: "xza-6s", label: "XZA+ (O) 6S" },
  { key: "xza-7s", label: "XZA+ (O) 7S" },
];

const COLORS = [
  { key: "black",  hex: "#1A1A1A", label: "Stellar Black" },
  { key: "white",  hex: "#F4F4F0", label: "Pristine White" },
  { key: "red",    hex: "#9B1E2E", label: "Oberon Red" },
  { key: "blue",   hex: "#1A3A6E", label: "Lunar Blue" },
];

const INCLUSIONS = [
  "Insurance & Maintenance",
  "Roadside Assistance",
  "Road Tax & Registration",
  "Annual Mileage Limit 15,000 KM",
];

export default function SubscriptionPage() {
  const [tenure, setTenure] = useState(24);
  const [variant, setVariant] = useState("xza-6s");
  const [color, setColor] = useState("black");

  const {
    sessionId, setSessionId, isStreaming,
  } = useConversationStore();
  const { send } = useTurnStream(sessionId);

  useEffect(() => {
    if (sessionId) return;
    createSession().then((s) => setSessionId(s.id)).catch(() => {});
  }, [sessionId, setSessionId]);

  const handleSend = useCallback(
    (text: string) => {
      if (!sessionId || isStreaming) return;
      send(text);
    },
    [sessionId, isStreaming, send],
  );

  const currentTenure = TENURES.find((t) => t.key === tenure) ?? TENURES[0];
  const currentColor = COLORS.find((c) => c.key === color);

  return (
    <div className="min-h-screen bg-background flex flex-col" style={{ paddingBottom: "56px" }}>
      <TopBar />

      <main className="flex-1 flex flex-col lg:flex-row gap-0 max-w-screen-xl mx-auto w-full">
        {/* Left: vehicle hero + variant/color pickers */}
        <div className="flex-1 flex flex-col">
          {/* Hero image */}
          <div
            className="relative flex-1"
            style={{ minHeight: "300px" }}
          >
            <div
              className="absolute inset-0"
              style={{ background: "linear-gradient(135deg, #0A0F12 0%, #151D22 100%)" }}
              aria-hidden="true"
            />
            <img
              src={SAFARI_IMAGE}
              alt="Tata Safari Dark Edition"
              className="absolute inset-0 w-full h-full object-cover"
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
            />
            {/* Gradient overlay */}
            <div
              className="absolute inset-0"
              style={{ background: "linear-gradient(to top, rgba(10,15,18,0.85) 0%, transparent 60%)" }}
              aria-hidden="true"
            />
            {/* Title overlay */}
            <div className="absolute bottom-unit-lg left-unit-lg">
              <h1 className="font-display font-extrabold text-on-surface" style={{ fontSize: "clamp(24px, 3.5vw, 40px)" }}>
                SAFARI DARK EDITION
              </h1>
              <p className="font-mono text-label-mono text-on-surface-variant mt-1 tracking-widest uppercase">
                VARIANT: XZA+ (O) 6S
              </p>
            </div>
          </div>

          {/* Variant + color selectors */}
          <div className="px-unit-lg py-unit-md bg-surface-container-lowest border-t border-outline-variant grid grid-cols-1 sm:grid-cols-2 gap-unit-lg">
            {/* Variant picker */}
            <div>
              <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mb-unit-sm">SELECT VARIANT</p>
              <div className="flex flex-col gap-unit-xs">
                {VARIANTS.map((v) => (
                  <label
                    key={v.key}
                    className={cn(
                      "flex items-center justify-between px-unit-md py-unit-sm rounded-lg border cursor-pointer transition-colors",
                      variant === v.key
                        ? "border-primary bg-primary/10 text-on-surface"
                        : "border-outline-variant text-on-surface-variant hover:border-outline",
                    )}
                  >
                    <span className="text-body-sm">{v.label}</span>
                    <div
                      className={cn(
                        "w-4 h-4 rounded-full border-2 flex items-center justify-center",
                        variant === v.key ? "border-primary" : "border-outline-variant",
                      )}
                    >
                      {variant === v.key && (
                        <div className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
                      )}
                    </div>
                    <input
                      type="radio"
                      name="variant"
                      value={v.key}
                      checked={variant === v.key}
                      onChange={() => setVariant(v.key)}
                      className="sr-only"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Color picker */}
            <div>
              <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mb-unit-sm">EXTERIOR COLOR</p>
              <div className="flex items-center gap-unit-sm mb-unit-xs">
                {COLORS.map((c) => (
                  <button
                    key={c.key}
                    onClick={() => setColor(c.key)}
                    aria-label={c.label}
                    className={cn(
                      "w-10 h-10 rounded-full border-2 transition-all",
                      color === c.key ? "border-primary scale-110" : "border-transparent hover:border-outline",
                    )}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
              {currentColor && (
                <p className="font-mono text-[11px] text-on-surface-variant">
                  Selected: <span className="text-on-surface">{currentColor.label}</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Right: subscription quote */}
        <div className="w-full lg:w-[480px] flex-shrink-0 flex flex-col gap-unit-md p-unit-lg border-t lg:border-t-0 lg:border-l border-outline-variant">
          {/* Quote card */}
          <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-lg flex flex-col gap-unit-md">
            {/* Header */}
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display font-bold text-headline-sm text-on-surface">Subscription Quote</h2>
                <p className="font-mono text-label-mono text-on-surface-variant mt-[2px] uppercase tracking-wider">
                  POWERED BY <span className="text-on-surface font-bold">ORIX</span>
                </p>
              </div>
              <span className="font-mono text-[10px] bg-primary/20 text-primary border border-primary/40 rounded-full px-unit-sm py-[3px] tracking-wider uppercase">
                ALL-INCLUSIVE
              </span>
            </div>

            {/* Tenure tabs */}
            <div>
              <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mb-unit-sm">CHOOSE TENURE</p>
              <div className="flex rounded-lg border border-outline-variant overflow-hidden">
                {TENURES.map((t) => (
                  <button
                    key={t.key}
                    onClick={() => setTenure(t.key)}
                    className={cn(
                      "flex-1 py-unit-sm font-mono text-label-mono tracking-wider transition-colors",
                      tenure === t.key
                        ? "bg-surface-container text-on-surface"
                        : "text-on-surface-variant hover:text-on-surface",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Price */}
            <div className="text-center py-unit-sm">
              <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest">MONTHLY SUBSCRIPTION</p>
              <p className="font-display font-extrabold text-on-surface mt-unit-xs" style={{ fontSize: "52px", lineHeight: 1 }}>
                <span style={{ fontSize: "24px" }}>&#8377; </span>
                {currentTenure.price.toLocaleString("en-IN")}
                <span className="font-mono font-normal text-on-surface-variant" style={{ fontSize: "18px" }}>/mo</span>
              </p>
              <p className="font-mono text-label-mono text-status-success uppercase tracking-widest mt-unit-xs">
                NO DOWN PAYMENT REQUIRED
              </p>
            </div>

            {/* Inclusions */}
            <div className="flex flex-col gap-unit-sm">
              {INCLUSIONS.map((item) => (
                <div key={item} className="flex items-center justify-between py-unit-xs border-b border-outline-variant/40">
                  <span className="text-body-sm text-on-surface">{item}</span>
                  <span className="font-mono text-[10px] text-status-success border border-status-success/40 bg-status-success/10 rounded px-[6px] py-[2px] tracking-wider">
                    INCLUDED
                  </span>
                </div>
              ))}
            </div>

            {/* CTA */}
            <button className="w-full py-unit-md bg-primary text-on-primary rounded font-mono text-label-mono tracking-widest hover:shadow-glow transition-all font-bold">
              BOOK NOW
            </button>

            <p className="font-mono text-[11px] text-on-surface-variant text-center italic">
              *Pricing subject to credit approval and document verification.
            </p>
          </div>

          {/* Need custom plan card */}
          <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md flex items-center gap-unit-md">
            <div className="w-10 h-10 rounded-full bg-surface-container-high border border-outline-variant flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-primary text-[18px]" aria-hidden="true">support_agent</span>
            </div>
            <div className="flex-1">
              <p className="font-mono text-label-mono text-on-surface tracking-wider">Need a custom plan?</p>
              <p className="font-mono text-[11px] text-on-surface-variant mt-[2px]">
                Talk to our Concierge for corporate rates.
              </p>
            </div>
            <button
              onClick={() => window.dispatchEvent(new CustomEvent("tata:open-concierge"))}
              className="w-9 h-9 flex items-center justify-center border border-outline-variant rounded text-on-surface-variant hover:border-primary hover:text-primary transition-colors"
              aria-label="Open concierge chat"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chat_bubble</span>
            </button>
          </div>
        </div>
      </main>

      <BottomUtilityBar />
    </div>
  );
}
