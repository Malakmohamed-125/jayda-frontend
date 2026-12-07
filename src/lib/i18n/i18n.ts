import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { readPreference, writePreference } from '@/lib/storage/preferences';
import { ar } from './locales/ar';
import { en } from './locales/en';

export const SUPPORTED_LANGUAGES = ['ar', 'en'] as const;
export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const resources = { ar: { translation: ar }, en: { translation: en } } as const;

function initialLanguage(): AppLanguage {
  const saved = readPreference('language');
  return saved === 'en' ? 'en' : 'ar'; // Arabic-first (ARCH 16)
}

export function applyDocumentDirection(language: string): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
}

export const i18n = i18next.createInstance();

void i18n.use(initReactI18next).init({
  resources,
  lng: initialLanguage(),
  fallbackLng: 'ar',
  supportedLngs: SUPPORTED_LANGUAGES,
  interpolation: { escapeValue: false }, // React escapes
  returnNull: false,
  initAsync: false,
});

applyDocumentDirection(i18n.language);
i18n.on('languageChanged', (language) => {
  applyDocumentDirection(language);
  writePreference('language', language);
});
