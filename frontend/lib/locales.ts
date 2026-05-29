/**
 * Languages the concierge can hold a conversation in.
 *
 * The list is intentionally limited to BCP-47 codes Sarvam's bulbul:v2
 * supports natively, so picking a language activates both:
 *   1. LLM reply rendered in that script (synthesizer prompt steering)
 *   2. TTS spoken in that voice (Sarvam target_language_code)
 *
 * Adding a new entry here is sufficient on the frontend — the backend
 * `_LANGUAGE_NAME` map in synthesizer.py needs the same code added.
 */

export interface Locale {
  /** BCP-47 code. */
  code: string;
  /** Native script label (what the speaker calls their language). */
  label: string;
  /** English label (for the dropdown when in English mode). */
  english: string;
  /** Two-letter short code for the picker chip. */
  short: string;
  /** Sarvam speaker that fits this language best. */
  voice?: string;
}

export const LOCALES: Locale[] = [
  { code: "en-IN", label: "English",  english: "English",  short: "EN", voice: "anushka" },
  { code: "hi-IN", label: "हिन्दी",     english: "Hindi",    short: "HI", voice: "anushka" },
  { code: "ta-IN", label: "தமிழ்",     english: "Tamil",    short: "TA", voice: "vidya" },
  { code: "te-IN", label: "తెలుగు",    english: "Telugu",   short: "TE", voice: "anushka" },
  { code: "mr-IN", label: "मराठी",      english: "Marathi",  short: "MR", voice: "manisha" },
  { code: "bn-IN", label: "বাংলা",      english: "Bengali",  short: "BN", voice: "anushka" },
  { code: "kn-IN", label: "ಕನ್ನಡ",     english: "Kannada",  short: "KN", voice: "arya" },
  { code: "ml-IN", label: "മലയാളം",  english: "Malayalam",short: "ML", voice: "anushka" },
  { code: "gu-IN", label: "ગુજરાતી",    english: "Gujarati", short: "GU", voice: "anushka" },
  { code: "pa-IN", label: "ਪੰਜਾਬੀ",     english: "Punjabi",  short: "PA", voice: "anushka" },
];

export function findLocale(code: string): Locale {
  return LOCALES.find((l) => l.code === code) ?? LOCALES[0];
}
