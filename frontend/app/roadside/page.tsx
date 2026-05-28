"use client";

/**
 * /roadside — Live RSA dispatch surface.
 * Centered single-column 720px max.
 * Matches screenshot 11.19.15.
 */

import TopBar from "@/components/design-system/TopBar";
import BottomUtilityBar from "@/components/design-system/BottomUtilityBar";

// ---------------------------------------------------------------------------
// Dark topo map placeholder with cyan technician dot
// ---------------------------------------------------------------------------

function DispatchMap() {
  return (
    <div
      className="relative w-full rounded-xl overflow-hidden"
      style={{ height: "180px", background: "radial-gradient(ellipse at 55% 50%, #0E2030 0%, #0A0F12 80%)" }}
      aria-label="Live technician location map"
    >
      <svg className="absolute inset-0 w-full h-full opacity-30" viewBox="0 0 600 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {/* Road grid */}
        <line x1="0"   y1="90"  x2="600" y2="90"  stroke="#3A4A53" strokeWidth="2" />
        <line x1="300" y1="0"   x2="300" y2="180" stroke="#3A4A53" strokeWidth="2" />
        <line x1="0"   y1="45"  x2="600" y2="45"  stroke="#3A4A53" strokeWidth="1" />
        <line x1="0"   y1="135" x2="600" y2="135" stroke="#3A4A53" strokeWidth="1" />
        <line x1="150" y1="0"   x2="150" y2="180" stroke="#3A4A53" strokeWidth="1" />
        <line x1="450" y1="0"   x2="450" y2="180" stroke="#3A4A53" strokeWidth="1" />
        {/* City glow */}
        <circle cx="320" cy="95" r="8"  fill="#67E8F9" opacity="0.9" />
        <circle cx="320" cy="95" r="20" fill="#67E8F9" opacity="0.2" />
        <circle cx="320" cy="95" r="36" fill="#67E8F9" opacity="0.08" />
      </svg>

      {/* LIVE TRACKING badge */}
      <div className="absolute bottom-unit-sm right-unit-sm flex items-center gap-unit-xs bg-surface-container/90 border border-outline-variant rounded px-unit-sm py-[4px]">
        <span className="w-1.5 h-1.5 rounded-full bg-status-success animate-pulse" aria-hidden="true" />
        <span className="font-mono text-[10px] text-on-surface uppercase tracking-widest">LIVE TRACKING</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function RoadsidePage() {
  return (
    <div className="min-h-screen bg-background flex flex-col" style={{ paddingBottom: "56px" }}>
      <TopBar />

      <main className="flex-1 px-unit-md py-unit-lg">
        <div className="max-w-[720px] mx-auto flex flex-col gap-unit-lg">

          {/* LIVE RESPONSE ACTIVE */}
          <div className="flex items-center gap-unit-sm">
            <span className="w-2.5 h-2.5 rounded-full bg-status-success animate-pulse" aria-hidden="true" />
            <span className="font-mono text-label-mono text-status-success uppercase tracking-widest">
              LIVE RESPONSE ACTIVE
            </span>
          </div>

          {/* Alert card */}
          <div className="bg-surface-container-low border border-primary/40 border-l-4 border-l-primary rounded-xl p-unit-md flex items-start gap-unit-md">
            <div className="w-10 h-10 rounded-lg bg-primary-container flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">warning</span>
            </div>
            <div>
              <h2 className="font-display font-bold text-headline-sm text-on-surface">Help is on the way</h2>
              <p className="text-body-sm text-on-surface-variant mt-unit-xs">
                Your request has been dispatched. A certified technician is currently
                navigating to your coordinates.
              </p>
            </div>
          </div>

          {/* Dispatch card */}
          <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md flex flex-col gap-unit-md">
            {/* Top row: Dispatch ID + ETA */}
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">DISPATCH ID</p>
                <p className="font-mono font-bold text-primary text-body-md mt-[2px]">#RSA-992-TX</p>
              </div>
              <div className="text-right">
                <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">ETA</p>
                <p className="font-display font-extrabold text-on-surface" style={{ fontSize: "36px", lineHeight: 1.1 }}>
                  14 MIN
                </p>
              </div>
            </div>

            {/* Mid row: Technician + Location */}
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">TECHNICIAN</p>
                <p className="font-display font-bold text-body-md text-on-surface mt-[2px]">Rajesh Kumar</p>
                <p className="font-mono text-[11px] text-on-surface-variant">Master Tech · 4.9&#9733;</p>
              </div>
              <div className="text-right">
                <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">LOCATION</p>
                <p className="text-body-sm text-on-surface mt-[2px]">NH-44, Sector 18</p>
                <p className="font-mono text-[11px] text-on-surface-variant">28.5355&#176; N, 77.3910&#176; E</p>
              </div>
            </div>

            {/* Map */}
            <DispatchMap />
          </div>

          {/* Service details */}
          <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md">
            <h3 className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mb-unit-md">
              SERVICE DETAILS
            </h3>
            <div className="flex flex-col gap-unit-sm divide-y divide-outline-variant/40">
              {[
                { label: "Vehicle",         value: "TATA NEXON (GJ01-XX-0000)", mono: true },
                { label: "Issue Reported",  value: "Flat Battery / No Start",    mono: false },
                { label: "Coverage",        value: "RSA GOLD · ACTIVE",          mono: true, green: true },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between pt-unit-sm first:pt-0">
                  <span className="text-body-sm text-on-surface-variant">{row.label}</span>
                  <span
                    className={
                      row.green
                        ? "font-mono text-label-mono text-status-success tracking-wider"
                        : row.mono
                        ? "font-mono text-label-mono text-on-surface tracking-wider"
                        : "text-body-sm text-on-surface"
                    }
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-col gap-unit-sm">
            <a
              href="tel:18002098282"
              className="w-full flex items-center justify-center gap-unit-sm py-unit-md rounded-xl bg-primary text-on-primary font-mono text-label-mono tracking-widest hover:shadow-glow transition-all text-center"
              aria-label="Call technician"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">phone</span>
              CALL TECHNICIAN
            </a>
            <a
              href="tel:18002098282"
              className="w-full flex items-center justify-center gap-unit-sm py-unit-md rounded-xl border border-outline-variant text-on-surface font-mono text-label-mono tracking-widest hover:border-primary/50 hover:text-primary transition-colors text-center"
              aria-label="Contact Tata helpline"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">support_agent</span>
              CONTACT TATA HELPLINE
            </a>
          </div>
        </div>
      </main>

      <BottomUtilityBar />
    </div>
  );
}
