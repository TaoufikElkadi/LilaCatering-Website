// Server side only: this file holds all three languages. Client code gets the
// active language through useLanguage() and the price helpers from
// utils/translate.ts; importing this file there ships every language.
import en from './locales/en.ts';
import fr from './locales/fr.ts';
import nl from './locales/nl.ts';
import { translate, type Lang } from './translate.ts';

export * from './translate.ts';

const translations = { en, fr, nl };

export function getTranslation(lang: Lang, path: string): any {
  return translate(translations[lang], path) ?? translate(translations.en, path) ?? '';
}

export function getAvailableLanguages(): Lang[] {
  return Object.keys(translations) as Lang[];
}

export function getLanguageName(lang: Lang): string {
  const names = {
    en: 'English',
    fr: 'Français',
    nl: 'Nederlands'
  };
  return names[lang] || lang;
}

export function getTranslatedMenuItem(lang: Lang, itemId: string): { 
  name: string; 
  description: string;
  ingredients?: string[];
  culturalInfo?: string;
  servingSize?: string;
} | null {
  const translation = getTranslation(lang, `menuBuilder.menuItems.${itemId}`);
  if (translation && translation.name) {
    return {
      name: translation.name,
      description: translation.description,
      ingredients: translation.ingredients,
      culturalInfo: translation.culturalInfo,
      servingSize: translation.servingSize,
    };
  }
  return null;
}
