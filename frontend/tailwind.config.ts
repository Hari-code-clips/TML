import type { Config } from "tailwindcss";

export default {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // ── Surfaces ──────────────────────────────────────────────────────────
        surface: "#f8f9ff",                      // Magnolia — page background
        "surface-dim": "#cbdbf6",
        "surface-bright": "#f8f9ff",
        "surface-container-lowest": "#ffffff",
        "surface-container-low": "#eff3ff",
        "surface-container": "#e6eeff",
        "surface-container-high": "#dde9ff",
        "surface-container-highest": "#d4e3ff",
        "surface-variant": "#d4e3ff",
        background: "#f8f9ff",

        // ── Text on surfaces ──────────────────────────────────────────────────
        "on-surface": "#0c1c30",
        "on-surface-variant": "#414751",
        "on-background": "#0c1c30",
        "inverse-surface": "#223146",
        "inverse-on-surface": "#ebf1ff",

        // ── Outlines ──────────────────────────────────────────────────────────
        outline: "#717782",
        "outline-variant": "#c1c7d3",

        // ── Primary (Tata Denim) ──────────────────────────────────────────────
        primary: "#004f8e",
        "on-primary": "#ffffff",
        "primary-container": "#1467b3",
        "on-primary-container": "#d6e5ff",
        "inverse-primary": "#a3c9ff",
        "primary-fixed": "#d3e3ff",
        "primary-fixed-dim": "#a3c9ff",
        "on-primary-fixed": "#001c39",
        "on-primary-fixed-variant": "#004883",

        // ── Secondary ─────────────────────────────────────────────────────────
        secondary: "#2d628f",
        "on-secondary": "#ffffff",
        "secondary-container": "#9acbfe",
        "on-secondary-container": "#1e5682",

        // ── Tertiary (Tata Red — accents and emergencies only) ────────────────
        tertiary: "#a00020",
        "on-tertiary": "#ffffff",
        "tertiary-container": "#cd002c",
        "on-tertiary-container": "#ffdcdb",
        "tertiary-fixed": "#ffdad8",
        "tertiary-fixed-dim": "#ffb3b1",

        // ── Error ─────────────────────────────────────────────────────────────
        error: "#ba1a1a",
        "on-error": "#ffffff",
        "error-container": "#ffdad6",
        "on-error-container": "#93000a",
      },

      fontFamily: {
        display: ["Manrope", "system-ui", "sans-serif"],
        body: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        mono: ['"Geist Mono"', "ui-monospace", "monospace"],
      },

      fontSize: {
        // §2.2 Typography scale
        "display-lg":   ["48px", { lineHeight: "1.1", letterSpacing: "-0.02em", fontWeight: "800" }],
        "display-md":   ["36px", { lineHeight: "1.2", letterSpacing: "-0.02em", fontWeight: "800" }],
        "headline-lg":  ["28px", { lineHeight: "1.3", letterSpacing: "-0.02em", fontWeight: "800" }],
        "headline-sm":  ["20px", { lineHeight: "1.4", letterSpacing: "-0.01em", fontWeight: "700" }],
        "body-lg":      ["18px", { lineHeight: "1.6", fontWeight: "500" }],
        "body-md":      ["16px", { lineHeight: "1.5", fontWeight: "400" }],
        "body-sm":      ["14px", { lineHeight: "1.5", fontWeight: "400" }],
        "label-mono":   ["12px", { lineHeight: "1",   letterSpacing: "0.02em", fontWeight: "500" }],
        // Mobile override
        "display-lg-m": ["32px", { lineHeight: "1.2", letterSpacing: "-0.02em", fontWeight: "800" }],
      },

      spacing: {
        // §2.3 Spacing tokens
        "unit-xs": "4px",
        "unit-sm": "8px",
        "unit-md": "16px",
        "unit-lg": "24px",
        "unit-xl": "48px",
      },

      maxWidth: {
        container: "1280px",
      },

      borderRadius: {
        sm: "0.125rem",      // 2px
        DEFAULT: "0.25rem",  // 4px — buttons, inputs
        md: "0.375rem",      // 6px
        lg: "0.5rem",        // 8px — cards
        xl: "0.75rem",       // 12px
        full: "9999px",      // VoiceButton, pills
      },

      boxShadow: {
        // §2.4 Elevation — single allowed soft shadow for floating elements
        float: "0 4px 20px rgba(15, 31, 51, 0.05)",
      },
    },
  },
  plugins: [],
} satisfies Config;
