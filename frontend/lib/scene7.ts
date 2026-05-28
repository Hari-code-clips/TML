/**
 * Scene7 CDN URL builder for Tata Motors vehicle images.
 * Pattern from UI.md §9.1.
 */

type Scene7Preset = "$BA-1920-925-D$" | "$HC-264-129-D$" | "$HL-50-33-D$";

export function scene7Url(
  imageKey: string,
  preset: Scene7Preset = "$HC-264-129-D$",
): string {
  return `https://s7ap1.scene7.com/is/image/tatamotors/${imageKey}?${preset}&fit=crop&fmt=avif-alpha`;
}

/**
 * Map of model_id → Scene7 image key for known Tata models.
 * Used as a fallback when hero_image_key is not present in the payload.
 */
export const MODEL_IMAGE_KEYS: Record<string, string> = {
  nexon_ev: "Nexon-EV-facelift",
  nexon: "Nexon-facelift",
  curvv_ev: "Curvv-EV",
  curvv: "Curvv",
  punch_ev: "Punch-EV",
  punch: "Punch",
  harrier: "Harrier",
  safari: "Safari",
  altroz: "Altroz-Racer",
  tiago: "Tiago-EV",
  tigor: "Tigor-EV",
  nexon_icng: "Nexon-iCNG",
};

export function modelImageKey(modelId: string): string {
  return MODEL_IMAGE_KEYS[modelId.toLowerCase()] ?? modelId;
}
