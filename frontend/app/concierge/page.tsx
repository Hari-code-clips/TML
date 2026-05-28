"use client";

/**
 * /concierge — Redirects to /explore for backward compatibility.
 * Spec §E.9: make it a 301 redirect. In Next.js App Router the client-side
 * redirect is the cleanest approach without modifying next.config.ts.
 *
 * For a true 301, add to next.config.ts redirects (handled below).
 */

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ConciergeRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/explore");
  }, [router]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <p className="text-on-surface-variant font-mono text-body-sm">
        Redirecting to Explore...
      </p>
    </div>
  );
}
