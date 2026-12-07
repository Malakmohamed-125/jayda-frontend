/**
 * The ONLY module allowed to touch localStorage (enforced by ESLint).
 * Stores approved, non-sensitive UI preferences only (CHK 08, 16). Never patient data or tokens.
 */
const PREFIX = 'jayda.pref.';
const ALLOWED_KEYS = ['language', 'sidebarCollapsed'] as const;
export type PreferenceKey = (typeof ALLOWED_KEYS)[number];

export function readPreference(key: PreferenceKey): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export function writePreference(key: PreferenceKey, value: string): void {
  if (!ALLOWED_KEYS.includes(key)) return;
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    // storage unavailable or full: preferences are optional
  }
}
