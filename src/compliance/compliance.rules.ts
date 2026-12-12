import { daysBetween, IsoDate } from '../common/dates';
import { FieldError } from '../common/errors';

export const DOCUMENT_TYPES = ['licence', 'registration', 'insurance'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export type DocumentSet = Record<DocumentType, IsoDate>;

export interface ExpiredDocument {
  type: DocumentType;
  expiresOn: IsoDate;
  reason: 'EXPIRED' | 'EXPIRES_DURING_ASSIGNMENT';
}

/**
 * A document is valid through its expiry date (Dhaka calendar) and blocked from the next day.
 * With `untilDate`, a document that expires before that date also blocks (an assignment's last day).
 */
export function evaluateDocuments(docs: DocumentSet, onDate: IsoDate, untilDate?: IsoDate): ExpiredDocument[] {
  const result: ExpiredDocument[] = [];
  for (const type of DOCUMENT_TYPES) {
    const expiresOn = docs[type];
    if (expiresOn < onDate) result.push({ type, expiresOn, reason: 'EXPIRED' });
    else if (untilDate !== undefined && expiresOn < untilDate) {
      result.push({ type, expiresOn, reason: 'EXPIRES_DURING_ASSIGNMENT' });
    }
  }
  return result;
}

export function toFieldErrors(expired: ExpiredDocument[]): FieldError[] {
  return expired.map((doc) => ({ field: doc.type, code: doc.reason, meta: { expires_on: doc.expiresOn } }));
}

export type DocumentStatus = 'expired' | 'expiring' | 'valid';

/** Status of one document on a day: expired, expiring within `soonDays`, or valid. */
export function documentStatus(expiresOn: IsoDate, today: IsoDate, soonDays = 30) {
  const daysLeft = daysBetween(today, expiresOn);
  const status: DocumentStatus = daysLeft < 0 ? 'expired' : daysLeft <= soonDays ? 'expiring' : 'valid';
  return { expires_on: expiresOn, status, days_left: daysLeft };
}
