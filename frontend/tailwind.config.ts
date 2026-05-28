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
  plugins: [
    // EV dark theme — applied when [data-theme="ev"] is on <html>.
    // Overrides the same M3 surface/text/outline/primary/tertiary tokens
    // so existing components automatically adopt the dark palette.
    function ({ addBase }: { addBase: (styles: Record<string, Record<string, string>>) => void }) {
      addBase({
        '[data-theme="ev"]': {
          "--color-surface":                          "#0a0a0a",
          "--color-surface-dim":                      "#050505",
          "--color-surface-bright":                   "#111111",
          "--color-surface-container-lowest":         "#161618",
          "--color-surface-container-low":            "#1a1a1e",
          "--color-surface-container":                "#1e1e22",
          "--color-surface-container-high":           "#222226",
          "--color-surface-container-highest":        "#26262a",
          "--color-surface-variant":                  "#2a2a2e",
          "--color-background":                       "#0a0a0a",
          "--color-on-surface":                       "#f4f4f6",
          "--color-on-surface-variant":               "#b8b8be",
          "--color-on-background":                    "#f4f4f6",
          "--color-inverse-surface":                  "#dde3f0",
          "--color-inverse-on-surface":               "#111118",
          "--color-outline":                          "#606068",
          "--color-outline-variant":                  "#2a2a2e",
          "--color-primary":                          "#3ea6ff",
          "--color-on-primary":                       "#001d38",
          "--color-primary-container":                "#0a5a9e",
          "--color-on-primary-container":             "#c8e4ff",
          "--color-inverse-primary":                  "#004f8e",
          "--color-secondary":                        "#7dc8fe",
          "--color-on-secondary":                     "#003353",
          "--color-secondary-container":              "#004a78",
          "--color-on-secondary-container":           "#b8deff",
          "--color-tertiary":                         "#ff5d6c",
          "--color-on-tertiary":                      "#680010",
          "--color-tertiary-container":               "#920020",
          "--color-on-tertiary-container":            "#ffdad8",
          "--color-error":                            "#ffb4ab",
          "--color-on-error":                         "#690005",
          "--color-error-container":                  "#93000a",
          "--color-on-error-container":               "#ffdad6",
        },
      });
    },
  ],
} satisfies Config;
