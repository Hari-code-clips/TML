/**
 * Per-model color palettes for the /concierge color picker.
 *
 * Data sourced from data/catalog_scraped.json — every `swatch_hex` matches
 * the Tata configurator. Where the Scene7 CDN exposes a color-specific
 * banner (verified HTTP 200), `imageKey` carries that key and the hero
 * image swaps when the swatch is clicked. Where it does not, `imageKey`
 * is `null` — the hero stays put and the radial backdrop is tinted with
 * `hex` so the colour change is still visible.
 *
 * Do NOT invent imageKeys here. Add new ones only after confirming
 * 200 from
 *   https://s7ap1.scene7.com/is/image/{ns}/{key}?$BA-1920-925-D$&fmt=jpg
 */

export type Scene7Ns = "tatamotors" | "tatapassenger";

export interface ColorVariant {
  /** Stable identifier — lower-snake-case from the colour name. */
  key: string;
  /** Display name for the swatch label / a11y. */
  label: string;
  /** Hex used both for the swatch and the backdrop tint. */
  hex: string;
  /** Scene7 banner serving this exact colour, or null. */
  imageKey: { key: string; ns: Scene7Ns } | null;
}

export interface ModelPalette {
  /** Fallback hero shown when the active colour has no `imageKey`. */
  defaultHero: { key: string; ns: Scene7Ns };
  colors: ColorVariant[];
}

/**
 * One palette per model. Listed in the configurator order (Tata's own
 * default colour first), so taps land on a sensible variant.
 */
export const MODEL_COLOR_PALETTES: Record<string, ModelPalette> = {
  curvv_ev: {
    defaultHero: { key: "curv-ev-emp-vs", ns: "tatapassenger" },
    colors: [
      { key: "empowered_oxide",  label: "Empowered Oxide",  hex: "#3A4A55", imageKey: { key: "curv-ev-emp-vs", ns: "tatapassenger" } },
      { key: "pristine_white",   label: "Pristine White",   hex: "#F4F4F4", imageKey: null },
      { key: "pure_grey",        label: "Pure Grey",        hex: "#5C5F66", imageKey: null },
      { key: "pristine_black",   label: "Pristine Black",   hex: "#0F1011", imageKey: null },
      { key: "flame_red",        label: "Flame Red",        hex: "#B71C1C", imageKey: null },
    ],
  },
  curvv_ice: {
    defaultHero: { key: "home-banner-without-price", ns: "tatamotors" },
    colors: [
      { key: "pristine_white",   label: "Pristine White",   hex: "#F4F4F4", imageKey: null },
      { key: "pure_grey",        label: "Pure Grey",        hex: "#5C5F66", imageKey: null },
      { key: "flame_red",        label: "Flame Red",        hex: "#B71C1C", imageKey: null },
      { key: "opera_blue",       label: "Opera Blue",       hex: "#274C77", imageKey: null },
      { key: "pristine_black",   label: "Pristine Black",   hex: "#0F1011", imageKey: null },
    ],
  },
  nexon_ev: {
    defaultHero: { key: "nexon-ev-empowered-oxide", ns: "tatapassenger" },
    colors: [
      { key: "empowered_oxide",  label: "Empowered Oxide",  hex: "#3A4A55", imageKey: { key: "nexon-ev-empowered-oxide", ns: "tatapassenger" } },
      { key: "pristine_white",   label: "Pristine White",   hex: "#F4F4F4", imageKey: null },
      { key: "pure_grey",        label: "Pure Grey",        hex: "#5C5F66", imageKey: null },
      { key: "pristine_black",   label: "Pristine Black",   hex: "#0F1011", imageKey: null },
      { key: "flame_red",        label: "Flame Red",        hex: "#B71C1C", imageKey: null },
    ],
  },
  nexon_ice: {
    defaultHero: { key: "navigation-2", ns: "tatamotors" },
    colors: [
      { key: "pristine_white",   label: "Pristine White",   hex: "#F4F4F4", imageKey: null },
      { key: "pure_grey",        label: "Pure Grey",        hex: "#5C5F66", imageKey: null },
      { key: "flame_red",        label: "Flame Red",        hex: "#B71C1C", imageKey: null },
      { key: "cosmic_gold",      label: "Cosmic Gold",      hex: "#B69465", imageKey: null },
      { key: "meteor_blue",      label: "Meteor Blue",      hex: "#0F2C4D", imageKey: null },
      { key: "pristine_black",   label: "Pristine Black",   hex: "#0F1011", imageKey: null },
    ],
  },
  harrier_ev: {
    defaultHero: { key: "harrier-ev-empowered-awd-nainitalnocturne", ns: "tatapassenger" },
    colors: [
      { key: "nainital_nocturne", label: "Nainital Nocturne", hex: "#1F2A34", imageKey: { key: "harrier-ev-empowered-awd-nainitalnocturne", ns: "tatapassenger" } },
      { key: "empowered_oxide",   label: "Empowered Oxide",   hex: "#3A4A55", imageKey: null },
      { key: "pristine_white",    label: "Pristine White",    hex: "#F4F4F4", imageKey: null },
      { key: "pure_grey",         label: "Pure Grey",         hex: "#5C5F66", imageKey: null },
      { key: "cosmic_gold",       label: "Cosmic Gold",       hex: "#B69465", imageKey: null },
    ],
  },
  harrier_ice: {
    defaultHero: { key: "nitro-crimson-navigation", ns: "tatamotors" },
    colors: [
      { key: "nitro_crimson",    label: "Nitro Crimson",    hex: "#7A1F1F", imageKey: { key: "nitro-crimson-navigation", ns: "tatamotors" } },
      { key: "pure_grey",        label: "Pure Grey",        hex: "#5C5F66", imageKey: null },
      { key: "daytona_grey",     label: "Daytona Grey",     hex: "#3F4750", imageKey: null },
      { key: "fearless_red",     label: "Fearless Red",     hex: "#B71C1C", imageKey: null },
      { key: "pristine_white",   label: "Pristine White",   hex: "#F4F4F4", imageKey: null },
      { key: "seaweed_green",    label: "Seaweed Green",    hex: "#3A5F4A", imageKey: null },
      { key: "sunlit_yellow",    label: "Sunlit Yellow",    hex: "#E2B23A", imageKey: null },
    ],
  },
  safari: {
    defaultHero: { key: "safari-red-dark-navigation", ns: "tatamotors" },
    colors: [
      { key: "red_dark",         label: "Red #DARK",        hex: "#B71C1C", imageKey: { key: "safari-red-dark-navigation", ns: "tatamotors" } },
      { key: "pure_grey",        label: "Pure Grey",        hex: "#5C5F66", imageKey: null },
      { key: "frost_white",      label: "Frost White",      hex: "#EDEDED", imageKey: null },
      { key: "daytona_grey",     label: "Daytona Grey",     hex: "#3F4750", imageKey: null },
      { key: "royal_blue",       label: "Royal Blue",       hex: "#1F3A6E", imageKey: null },
      { key: "supernova_copper", label: "Supernova Copper", hex: "#B96A39", imageKey: null },
      { key: "cosmic_gold",      label: "Cosmic Gold",      hex: "#B69465", imageKey: null },
      { key: "pristine_black",   label: "Pristine Black",   hex: "#0F1011", imageKey: null },
    ],
  },
  punch_ev: {
    defaultHero: { key: "punch-ev-fearlessyellow", ns: "tatapassenger" },
    colors: [
      { key: "fearless_yellow",  label: "Fearless Yellow",  hex: "#EFC23B", imageKey: { key: "punch-ev-fearlessyellow", ns: "tatapassenger" } },
      { key: "pure_grey",        label: "Pure Grey",        hex: "#5C5F66", imageKey: null },
      { key: "empowered_oxide",  label: "Empowered Oxide",  hex: "#3A4A55", imageKey: null },
      { key: "pristine_white",   label: "Pristine White",   hex: "#F4F4F4", imageKey: null },
      { key: "bengal_rouge",     label: "Bengal Rouge",     hex: "#7E1C24", imageKey: null },
      { key: "supernova_copper", label: "Supernova Copper", hex: "#B96A39", imageKey: null },
      { key: "caramel",          label: "Caramel",          hex: "#A77A53", imageKey: null },
    ],
  },
  punch_ice: {
    defaultHero: { key: "punch-mce-navigation", ns: "tatamotors" },
    colors: [
      { key: "pristine_white",   label: "Pristine White",   hex: "#F4F4F4", imageKey: null },
      { key: "pure_grey",        label: "Pure Grey",        hex: "#5C5F66", imageKey: null },
      { key: "bengal_rouge",     label: "Bengal Rouge",     hex: "#7E1C24", imageKey: null },
      { key: "supernova_copper", label: "Supernova Copper", hex: "#B96A39", imageKey: null },
      { key: "caramel",          label: "Caramel",          hex: "#A77A53", imageKey: null },
      { key: "fearless_yellow",  label: "Fearless Yellow",  hex: "#EFC23B", imageKey: null },
    ],
  },
  altroz: {
    defaultHero: { key: "altroz-homepage-banner-desktop", ns: "tatamotors" },
    colors: [
      { key: "pristine_white",   label: "Pristine White",   hex: "#F4F4F4", imageKey: null },
      { key: "pure_grey",        label: "Pure Grey",        hex: "#5C5F66", imageKey: null },
      { key: "royal_blue",       label: "Royal Blue",       hex: "#1F3A6E", imageKey: null },
      { key: "ember_glow",       label: "Ember Glow",       hex: "#C25B2A", imageKey: null },
      { key: "dune_glow",        label: "Dune Glow",        hex: "#C9A578", imageKey: null },
    ],
  },
  tiago_ev: {
    defaultHero: { key: "tiago-ev-jogger-banner-d", ns: "tatapassenger" },
    colors: [
      { key: "tropical_mist",    label: "Tropical Mist",    hex: "#9DC9D6", imageKey: null },
      { key: "pristine_white",   label: "Pristine White",   hex: "#F4F4F4", imageKey: null },
      { key: "pure_grey",        label: "Pure Grey",        hex: "#5C5F66", imageKey: null },
      { key: "daytona_grey",     label: "Daytona Grey",     hex: "#3F4750", imageKey: null },
      { key: "midnight_plum",    label: "Midnight Plum",    hex: "#4A1F2E", imageKey: null },
    ],
  },
  tiago_ice: {
    defaultHero: { key: "overview-tiago-web", ns: "tatamotors" },
    colors: [
      { key: "vibrance_varanasi", label: "Vibrance Varanasi", hex: "#E8B23B", imageKey: null },
      { key: "pristine_white",    label: "Pristine White",    hex: "#F4F4F4", imageKey: null },
      { key: "pure_grey",         label: "Pure Grey",         hex: "#5C5F66", imageKey: null },
      { key: "mystic_sea_dawn",   label: "Mystic Sea Dawn",   hex: "#3A5C72", imageKey: null },
      { key: "dehradun_dew",      label: "Dehradun Dew",      hex: "#C5D5C7", imageKey: null },
    ],
  },
  tigor_ev: {
    defaultHero: { key: "tigor-ev-xz-magnetic-red", ns: "tatapassenger" },
    colors: [
      { key: "magnetic_red",     label: "Magnetic Red",     hex: "#A11F1A", imageKey: { key: "tigor-ev-xz-magnetic-red", ns: "tatapassenger" } },
      { key: "pristine_white",   label: "Pristine White",   hex: "#F4F4F4", imageKey: null },
      { key: "pure_grey",        label: "Pure Grey",        hex: "#5C5F66", imageKey: null },
      { key: "daytona_grey",     label: "Daytona Grey",     hex: "#3F4750", imageKey: null },
    ],
  },
  tigor_ice: {
    defaultHero: { key: "homepage-1", ns: "tatamotors" },
    colors: [
      { key: "magnetic_red",     label: "Magnetic Red",     hex: "#A11F1A", imageKey: null },
      { key: "pristine_white",   label: "Pristine White",   hex: "#F4F4F4", imageKey: null },
      { key: "pure_grey",        label: "Pure Grey",        hex: "#5C5F66", imageKey: null },
      { key: "daytona_grey",     label: "Daytona Grey",     hex: "#3F4750", imageKey: null },
      { key: "arizona_blue",     label: "Arizona Blue",     hex: "#3F6FA7", imageKey: null },
    ],
  },
  sierra: {
    defaultHero: { key: "sierra-new-web", ns: "tatamotors" },
    colors: [
      { key: "empowered_oxide",  label: "Empowered Oxide",  hex: "#3A4A55", imageKey: null },
      { key: "pristine_white",   label: "Pristine White",   hex: "#F4F4F4", imageKey: null },
      { key: "pure_grey",        label: "Pure Grey",        hex: "#5C5F66", imageKey: null },
      { key: "cosmic_gold",      label: "Cosmic Gold",      hex: "#B69465", imageKey: null },
      { key: "daytona_grey",     label: "Daytona Grey",     hex: "#3F4750", imageKey: null },
    ],
  },
  xpres: {
    defaultHero: { key: "new-xpres-banner-desktop", ns: "tatamotors" },
    colors: [
      { key: "pristine_white",   label: "Pristine White",   hex: "#F4F4F4", imageKey: null },
      { key: "espresso_brown",   label: "Espresso Brown",   hex: "#5A3A2A", imageKey: null },
      { key: "pure_grey",        label: "Pure Grey",        hex: "#5C5F66", imageKey: null },
    ],
  },
};

/**
 * Convenience: returns the resolved Scene7 URL for the active colour, or
 * the default-hero URL when the colour has no specific banner.
 */
export function paletteHeroUrl(modelId: string, colorKey: string): string {
  const palette = MODEL_COLOR_PALETTES[modelId];
  if (!palette) return "";
  const active = palette.colors.find((c) => c.key === colorKey);
  const target = active?.imageKey ?? palette.defaultHero;
  return `https://s7ap1.scene7.com/is/image/${target.ns}/${target.key}?$BA-1920-925-D$&fmt=avif-alpha`;
}

/**
 * Neutral hero backdrop — the default cyan-tinted radial used everywhere
 * a vehicle silhouette is shown without an active colour swatch. Keep all
 * card / panel / featured-row image surfaces on this gradient so the
 * surface set reads as one design system.
 */
export const HERO_BACKDROP_NEUTRAL =
  "radial-gradient(ellipse at 50% 60%, rgba(103,232,249,0.10) 0%, rgba(14,20,25,0.95) 65%, #0E1419 100%)";

/**
 * Build a CSS gradient that tints the hero backdrop with the active swatch
 * hex. Keep the alpha low so the vehicle silhouette stays readable.
 */
export function paletteBackdrop(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const rgba = (a: number) => `rgba(${r},${g},${b},${a})`;
  // Cyan brand wash underneath + colour-tinted core so neutral colours
  // (white/grey) still show some life.
  return `radial-gradient(ellipse at 50% 60%, ${rgba(0.32)} 0%, ${rgba(0.10)} 35%, rgba(14,20,25,0.95) 70%, #0E1419 100%)`;
}
