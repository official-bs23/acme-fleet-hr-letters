import { Language } from './language';

type Message = Record<Language, string>;

/** Error messages a phone can show as they are, in English and Bangla. */
export const ERROR_MESSAGES = {
  VALIDATION_FAILED: { en: 'Some fields need fixing.', bn: 'কিছু তথ্য ঠিক করতে হবে।' },
  MALFORMED_REQUEST: { en: 'The request could not be read.', bn: 'অনুরোধটি পড়া যায়নি।' },
  UNAUTHENTICATED: { en: 'Please sign in again.', bn: 'অনুগ্রহ করে আবার সাইন ইন করুন।' },
  INVALID_CREDENTIALS: { en: 'Email or password is wrong.', bn: 'ইমেইল বা পাসওয়ার্ড ভুল।' },
  FORBIDDEN: { en: 'You are not allowed to do this.', bn: 'আপনার এই কাজের অনুমতি নেই।' },
  NOT_FOUND: { en: 'We could not find that.', bn: 'এটি খুঁজে পাওয়া যায়নি।' },
  DOCUMENT_EXPIRED: {
    en: 'Not allowed: a document has expired.',
    bn: 'অনুমতি নেই: একটি কাগজের মেয়াদ শেষ হয়েছে।',
  },
  ASSIGNMENT_OVERLAP: {
    en: 'This driver or truck already has an assignment on these dates.',
    bn: 'এই তারিখে চালক বা ট্রাকের আগে থেকেই একটি দায়িত্ব আছে।',
  },
  ASSIGNMENT_NOT_ACTIVE: { en: 'This assignment is not active.', bn: 'এই দায়িত্বটি সক্রিয় নয়।' },
  NO_ACTIVE_ASSIGNMENT: {
    en: 'You have no truck assigned for today.',
    bn: 'আজকের জন্য আপনাকে কোনো ট্রাক দেওয়া হয়নি।',
  },
  TRIP_ALREADY_IN_PROGRESS: {
    en: 'A trip is already in progress.',
    bn: 'একটি যাত্রা ইতিমধ্যে চলছে।',
  },
  TRIP_NOT_IN_PROGRESS: { en: 'This trip is not in progress.', bn: 'এই যাত্রাটি চলমান নয়।' },
  IDEMPOTENCY_KEY_REUSED: {
    en: 'This request key was already used for a different request.',
    bn: 'এই অনুরোধ কী অন্য একটি অনুরোধে ব্যবহার হয়েছে।',
  },
  REQUEST_IN_PROGRESS: {
    en: 'Your earlier request is still being processed. Try again shortly.',
    bn: 'আপনার আগের অনুরোধটি এখনও চলছে। একটু পরে আবার চেষ্টা করুন।',
  },
  RULE_CONFLICT: {
    en: 'Another active rule already sends this letter for the same reason.',
    bn: 'একই কারণে এই চিঠি পাঠানোর আরেকটি সক্রিয় নিয়ম আছে।',
  },
  RULE_NOT_ACTIVE: { en: 'Only an active rule can be run.', bn: 'শুধু সক্রিয় নিয়মই চালানো যায়।' },
  DUPLICATE: { en: 'This already exists.', bn: 'এটি আগে থেকেই আছে।' },
  LETTER_NOT_FAILED: {
    en: 'Only a letter whose mail failed can be retried.',
    bn: 'শুধু যে চিঠির মেইল ব্যর্থ হয়েছে সেটিই আবার পাঠানো যায়।',
  },
  TOO_MANY_REQUESTS: {
    en: 'Too many attempts. Please wait a minute and try again.',
    bn: 'অনেকবার চেষ্টা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।',
  },
  INTERNAL_ERROR: {
    en: 'Something went wrong. Please try again.',
    bn: 'কিছু একটা ভুল হয়েছে। আবার চেষ্টা করুন।',
  },
} satisfies Record<string, Message>;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

/** Field-level messages, keyed by a stable field error code. */
export const FIELD_MESSAGES = {
  REQUIRED: { en: 'This field is required.', bn: 'এই তথ্যটি দিতে হবে।' },
  INVALID: { en: 'This value is not valid.', bn: 'এই মানটি সঠিক নয়।' },
  TOO_LONG: { en: 'This value is too long.', bn: 'এই মানটি খুব বড়।' },
  OUT_OF_RANGE: { en: 'This value is out of range.', bn: 'এই মানটি সীমার বাইরে।' },
  NOT_ALLOWED: { en: 'This value is not allowed.', bn: 'এই মানটি অনুমোদিত নয়।' },
  UNKNOWN_FIELD: { en: 'This field is not accepted.', bn: 'এই তথ্যটি গ্রহণযোগ্য নয়।' },
  WEAK_PASSWORD: {
    en: 'Use at least 8 characters that are not a common password.',
    bn: 'কমপক্ষে ৮ অক্ষরের এমন পাসওয়ার্ড দিন যা সাধারণ নয়।',
  },
  EXPIRED: { en: 'This document has expired.', bn: 'এই কাগজের মেয়াদ শেষ হয়েছে।' },
  EXPIRES_DURING_ASSIGNMENT: {
    en: 'This document expires before the assignment ends.',
    bn: 'দায়িত্ব শেষ হওয়ার আগেই এই কাগজের মেয়াদ শেষ হবে।',
  },
  UNKNOWN_PLACEHOLDER: { en: 'This placeholder is not available.', bn: 'এই প্লেসহোল্ডারটি নেই।' },
  ACTIVE_RULE_EXISTS: {
    en: 'Another active rule already uses this letter type and trigger.',
    bn: 'আরেকটি সক্রিয় নিয়ম এই চিঠির ধরন ও কারণ ব্যবহার করছে।',
  },
  ALREADY_EXISTS: { en: 'This value is already in use.', bn: 'এই মানটি আগে থেকেই ব্যবহার হচ্ছে।' },
  END_BEFORE_START: { en: 'The end date is before the start date.', bn: 'শেষের তারিখ শুরুর তারিখের আগে।' },
} satisfies Record<string, Message>;

export type FieldErrorCode = keyof typeof FIELD_MESSAGES;
