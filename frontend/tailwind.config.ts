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
        background: "#0A0F12",
        surface: "#0A0F12",
        "surface-dim": "#0A0F12",
        "surface-bright": "#11181C",
        "surface-container-lowest": "#0E1419",
        "surface-container-low": "#11181C",
        "surface-container": "#151D22",
        "surface-container-high": "#1A232A",
        "surface-container-highest": "#1F2A32",
        "surface-variant": "#1A232A",

        // ── Text on surfaces ──────────────────────────────────────────────────
        "on-surface": "#E6EEF2",
        "on-surface-variant": "#9BB3BF",
        "on-background": "#E6EEF2",
        "inverse-surface": "#E6EEF2",
        "inverse-on-surface": "#0A0F12",

        // ── Outlines ──────────────────────────────────────────────────────────
        outline: "#3A4A53",
        "outline-variant": "#1F2A32",

        // ── Primary = cyan accent ──────────────────────────────────────────────
        primary: "#67E8F9",
        "on-primary": "#0A0F12",
        "primary-container": "#0F4F58",
        "on-primary-container": "#A5F3FC",
        "inverse-primary": "#0E7490",
        "primary-fixed": "#A5F3FC",
        "primary-fixed-dim": "#67E8F9",
        "on-primary-fixed": "#0A0F12",
        "on-primary-fixed-variant": "#155E64",

        // ── Secondary = warm white / off-white for headings ───────────────────
        secondary: "#F4F4F0",
        "on-secondary": "#0A0F12",
        "secondary-container": "#1F2A32",
        "on-secondary-container": "#F4F4F0",

        // ── Tertiary = yellow (TATA MOTORS underline + amber accents) ─────────
        tertiary: "#F0B100",
        "on-tertiary": "#0A0F12",
        "tertiary-container": "#3F2D00",
        "on-tertiary-container": "#FFCE3F",
        "tertiary-fixed": "#FFCE3F",
        "tertiary-fixed-dim": "#F0B100",

        // ── Error ─────────────────────────────────────────────────────────────
        error: "#F87171",
        "on-error": "#0A0F12",
        "error-container": "#3A1010",
        "on-error-container": "#FCA5A5",

        // ── Alert = orange for critical alarms ────────────────────────────────
        alert: "#FB923C",
        "on-alert": "#0A0F12",
        "alert-container": "#3A1F00",
        "on-alert-container": "#FED7AA",

        // ── Status semantics ──────────────────────────────────────────────────
        "status-success": "#34D399",
        "status-warning": "#FB923C",
        "status-failed": "#F87171",
      },

      fontFamily: {
        display: ["Manrope", "system-ui", "sans-serif"],
        body: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        mono: ['"Geist Mono"', "ui-monospace", "monospace"],
      },

      fontSize: {
        "display-lg":   ["48px", { lineHeight: "1.1", letterSpacing: "-0.02em", fontWeight: "800" }],
        "display-md":   ["36px", { lineHeight: "1.2", letterSpacing: "-0.02em", fontWeight: "800" }],
        "headline-lg":  ["28px", { lineHeight: "1.3", letterSpacing: "-0.02em", fontWeight: "800" }],
        "headline-sm":  ["20px", { lineHeight: "1.4", letterSpacing: "-0.01em", fontWeight: "700" }],
        "body-lg":      ["18px", { lineHeight: "1.6", fontWeight: "500" }],
        "body-md":      ["16px", { lineHeight: "1.5", fontWeight: "400" }],
        "body-sm":      ["14px", { lineHeight: "1.5", fontWeight: "400" }],
        "label-mono":   ["12px", { lineHeight: "1",   letterSpacing: "0.08em", fontWeight: "500" }],
        "display-lg-m": ["32px", { lineHeight: "1.2", letterSpacing: "-0.02em", fontWeight: "800" }],
      },

      spacing: {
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
        sm: "0.125rem",
        DEFAULT: "0.25rem",
        md: "0.375rem",
        lg: "0.5rem",
        xl: "0.75rem",
        full: "9999px",
      },

      boxShadow: {
        float: "0 8px 32px rgba(0, 0, 0, 0.5)",
        glow: "0 0 24px rgba(103, 232, 249, 0.35)",
      },
    },
  },
  plugins: [],
} satisfies Config;
