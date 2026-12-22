import { isBcgramLanguage } from '../assets/localization/bcgram';

/**
 * BCGram: the language of this opening, decided from `?hl=` and the saved settings.
 * Pure on purpose (no DOM, no global state) so it can be tested; `index.tsx` applies the result.
 */

// Served by Telegram: the codes of the `LangCode` union (types/index.ts), plus BridgeCore's `zh-hans`, `zh-hant`
// and `kk`. `pt` and `tet` are deliberately absent: we ship our own files for them.
const OFFICIAL_LANG_CODES = new Set([
  'en', 'ar', 'be', 'ca', 'nl', 'fr', 'de', 'id', 'it', 'ko', 'ms', 'fa', 'pl', 'pt-br', 'ru', 'es', 'tr', 'uk', 'uz',
  'zh-hans', 'zh-hant', 'kk',
]);

export type BootLanguageSource = 'manual' | 'default' | 'shipped' | 'official' | 'fallback';

export type BootLanguageInput = {
  hl?: string;
  language: string;
  wasLanguageSetManually?: boolean;
  lastBootHl?: string;
};

export type BootLanguage = {
  language: string;
  wasLanguageSetManually?: boolean;
  lastBootHl?: string;
  source: BootLanguageSource;
};

export function resolveBootLanguage(
  {
    hl: rawHl, language, wasLanguageSetManually, lastBootHl,
  }: BootLanguageInput,
  isShipped: (langCode: string) => boolean = isBcgramLanguage,
): BootLanguage {
  // An opening without `?hl=` (the head-office screen) says nothing, so it never counts as a change
  const hl = rawHl?.toLowerCase() || undefined;
  const isHlChanged = Boolean(hl && lastBootHl && hl !== lastBootHl);
  const nextBootHl = hl || lastBootHl;

  if (wasLanguageSetManually && !isHlChanged) {
    return {
      language, wasLanguageSetManually, lastBootHl: nextBootHl, source: 'manual',
    };
  }

  const result = (nextLanguage: string, source: BootLanguageSource): BootLanguage => ({
    language: nextLanguage, wasLanguageSetManually: false, lastBootHl: nextBootHl, source,
  });

  if (!hl) return result('ja', 'default');
  if (isShipped(hl)) return result(hl, 'shipped');
  if (OFFICIAL_LANG_CODES.has(hl)) return result(hl, 'official');
  return result('en', 'fallback');
}
