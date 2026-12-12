export type Language = 'en' | 'bn';

export const LANGUAGES: readonly Language[] = ['en', 'bn'];

/** First supported language in an Accept-Language header, else the fallback. */
export function resolveLanguage(acceptLanguage: string | undefined, fallback: Language = 'en'): Language {
  if (!acceptLanguage) return fallback;
  for (const part of acceptLanguage.split(',')) {
    const tag = part.split(';')[0].trim().toLowerCase().slice(0, 2);
    if (tag === 'bn' || tag === 'en') return tag;
  }
  return fallback;
}
