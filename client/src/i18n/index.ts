import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

// English namespaces
import enCommon from './en/common.json';
import enChild from './en/child.json';
import enParent from './en/parent.json';

// Hindi namespaces
import hiCommon from './hi/common.json';
import hiChild from './hi/child.json';
import hiParent from './hi/parent.json';

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        common: enCommon,
        child: enChild,
        parent: enParent,
      },
      hi: {
        common: hiCommon,
        child: hiChild,
        parent: hiParent,
      },
    },
    // Default namespace for useTranslation() without explicit ns
    defaultNS: 'common',
    fallbackLng: 'en',
    // Only support en and hi
    supportedLngs: ['en', 'hi'],
    // Use localStorage for language persistence
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'nl_language',
    },
    interpolation: {
      escapeValue: false, // React already escapes
    },
    // Don't try to load from a backend — all translations are bundled
    initImmediate: true,
  });

// Apply html lang before first paint, and keep it in sync on every change.
function applyHtmlLang(lng: string) {
  document.documentElement.lang = lng.startsWith('hi') ? 'hi' : 'en';
}
applyHtmlLang(i18n.language);
i18n.on('languageChanged', applyHtmlLang);

export default i18n;
