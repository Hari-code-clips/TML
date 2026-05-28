/**
 * Scene7 CDN URL builder for Tata Motors vehicle images.
 * Pattern from UI.md §9.1.
 *
 * The backend ships the canonical hero_image_key from the DB (sourced from
 * data/catalog_seed.json which was verified against the live site). Never
 * second-guess the key here — just build the URL.
 */

export type Scene7Preset =
  | "$BA-1920-925-D$"   // banner
  | "$HC-264-129-D$"    // nav thumb
  | "$HL-50-33-D$";     // logo
//  | "$HD-330-220-D$";   // gallery card

export function scene7Url(
  imageKey: string,
  preset: Scene7Preset = "$BA-1920-925-D$",
): string {
  if (!imageKey) return PLACEHOLDER_IMAGE;
  return `https://s7ap1.scene7.com/is/image/tatamotors/${encodeURIComponent(imageKey)}?${preset}&fit=crop&fmt=avif-alpha`;
}

/**
 * 1x1 transparent SVG used as the final fallback when a Scene7 image 404s.
 * Renders inline so the layout doesn't jump.
 */
export const PLACEHOLDER_IMAGE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 925">
      <rect width="100%" height="100%" fill="#e6eeff"/>
      <text x="50%" y="50%" font-family="Manrope, sans-serif" font-size="48" font-weight="800" fill="#004f8e" text-anchor="middle" dominant-baseline="middle">TATA MOTORS</text>
    </svg>`,
  );

/**
 * Build a small gallery from a hero image key.
 * Tata's Scene7 keys often come in families like `<key>`, `<key>-side`, etc.
 * We don't know which sub-keys exist; the gallery component uses onError to
 * filter out 404s at render time.
 */
export function galleryFrom(heroKey: string | null | undefined): string[] {
  if (!heroKey) return [];
  return [
    scene7Url(heroKey, "$BA-1920-925-D$"),
    scene7Url(heroKey, "$HC-264-129-D$"),
  ];
}
