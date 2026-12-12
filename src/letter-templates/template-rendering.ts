import { IsoDate } from '../common/dates';
import { FieldError } from '../common/errors';
import { Language } from '../common/language';

/** The only values a template can use. Templates are text; nothing in them is ever run as code. */
export const PLACEHOLDERS = [
  'driver.full_name',
  'driver.licence_number',
  'truck.registration_number',
  'document.name',
  'document.expires_on',
  'company.name',
  'letter.date',
  'blocked.count',
] as const;
export type Placeholder = (typeof PLACEHOLDERS)[number];
export type PlaceholderValues = Partial<Record<Placeholder, string>>;

const PLACEHOLDER_PATTERN = /\{\{\s*([a-z_]+(?:\.[a-z_]+)*)\s*\}\}/g;
const KNOWN = new Set<string>(PLACEHOLDERS);

export const TEMPLATE_TEXT_FIELDS = ['subject_en', 'body_en', 'subject_bn', 'body_bn'] as const;
export type TemplateText = Record<(typeof TEMPLATE_TEXT_FIELDS)[number], string>;

export function findPlaceholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1]);
}

/** One 422 entry per field that uses a placeholder outside the whitelist. */
export function validateTemplate(template: TemplateText): FieldError[] {
  return TEMPLATE_TEXT_FIELDS.flatMap((field) =>
    findPlaceholders(template[field])
      .filter((name) => !KNOWN.has(name))
      .map((name): FieldError => ({ field, code: 'UNKNOWN_PLACEHOLDER', meta: { placeholder: name } })),
  );
}

/**
 * Replaces each {{placeholder}} with its value in one pass. Inserted values are plain text and are
 * never scanned again, so a value that itself looks like a placeholder or markup stays as typed.
 */
export function renderTemplate(text: string, values: PlaceholderValues): string {
  return text.replace(PLACEHOLDER_PATTERN, (whole, name: string) => {
    const value = KNOWN.has(name) ? values[name as Placeholder] : undefined;
    return value ?? whole;
  });
}

const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const MONTHS: Record<Language, string[]> = {
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  bn: ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'],
};

export function toBanglaDigits(text: string): string {
  return text.replace(/[0-9]/g, (digit) => BANGLA_DIGITS[Number(digit)]);
}

/** "13 December 2026" in English; "১৩ ডিসেম্বর ২০২৬" in Bangla. */
export function formatLetterDate(date: IsoDate, language: Language): string {
  const [year, month, day] = date.split('-').map(Number);
  const text = `${day} ${MONTHS[language][month - 1]} ${year}`;
  return language === 'bn' ? toBanglaDigits(text) : text;
}

export function formatNumber(value: number, language: Language): string {
  return language === 'bn' ? toBanglaDigits(String(value)) : String(value);
}

const DOCUMENT_NAMES: Record<string, Record<Language, string>> = {
  licence: { en: 'driving licence', bn: 'ড্রাইভিং লাইসেন্স' },
  registration: { en: 'truck registration', bn: 'ট্রাকের রেজিস্ট্রেশন' },
  insurance: { en: 'truck insurance', bn: 'ট্রাকের বিমা' },
};

export function documentName(type: string, language: Language): string {
  return DOCUMENT_NAMES[type]?.[language] ?? type;
}

/** Raw facts about one letter; turned into placeholder values for one language. */
export interface LetterFacts {
  driverName: string;
  driverNameBn?: string | null;
  licenceNumber: string;
  registrationNumber?: string;
  documentType?: string;
  expiresOn?: IsoDate;
  companyName: string;
  today: IsoDate;
  blockedCount?: number;
}

export function letterValues(facts: LetterFacts, language: Language): PlaceholderValues {
  return {
    'driver.full_name': language === 'bn' ? facts.driverNameBn || facts.driverName : facts.driverName,
    'driver.licence_number': facts.licenceNumber,
    'truck.registration_number': facts.registrationNumber ?? '',
    'document.name': facts.documentType ? documentName(facts.documentType, language) : '',
    'document.expires_on': facts.expiresOn ? formatLetterDate(facts.expiresOn, language) : '',
    'company.name': facts.companyName,
    'letter.date': formatLetterDate(facts.today, language),
    'blocked.count': facts.blockedCount === undefined ? '' : formatNumber(facts.blockedCount, language),
  };
}

export interface RenderedLetter {
  subject: string;
  body: string;
}

export function renderLetter(template: TemplateText, facts: LetterFacts, language: Language): RenderedLetter {
  const values = letterValues(facts, language);
  return {
    subject: renderTemplate(language === 'bn' ? template.subject_bn : template.subject_en, values),
    body: renderTemplate(language === 'bn' ? template.body_bn : template.body_en, values),
  };
}
