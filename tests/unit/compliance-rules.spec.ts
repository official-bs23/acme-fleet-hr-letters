import fc from 'fast-check';
import { addDays } from '../../src/common/dates';
import { documentStatus, evaluateDocuments, toFieldErrors } from '../../src/compliance/compliance.rules';

const valid = { licence: '2027-01-01', registration: '2027-01-01', insurance: '2027-01-01' };

describe('document compliance check', () => {
  it('allows a document on its expiry date and blocks it the next day', () => {
    expect(evaluateDocuments({ ...valid, licence: '2026-12-13' }, '2026-12-13')).toEqual([]);
    expect(evaluateDocuments({ ...valid, licence: '2026-12-13' }, '2026-12-14')).toEqual([
      { type: 'licence', expiresOn: '2026-12-13', reason: 'EXPIRED' },
    ]);
  });

  it('blocks a document that expires before the last day of an assignment', () => {
    expect(evaluateDocuments({ ...valid, insurance: '2026-12-15' }, '2026-12-13', '2026-12-17')).toEqual([
      { type: 'insurance', expiresOn: '2026-12-15', reason: 'EXPIRES_DURING_ASSIGNMENT' },
    ]);
    expect(evaluateDocuments({ ...valid, insurance: '2026-12-17' }, '2026-12-13', '2026-12-17')).toEqual([]);
  });

  it('turns expired documents into field errors with the expiry date', () => {
    expect(toFieldErrors([{ type: 'registration', expiresOn: '2026-12-01', reason: 'EXPIRED' }])).toEqual([
      { field: 'registration', code: 'EXPIRED', meta: { expires_on: '2026-12-01' } },
    ]);
  });

  it('labels documents expired, expiring or valid', () => {
    expect(documentStatus('2026-12-12', '2026-12-13')).toEqual({
      expires_on: '2026-12-12',
      status: 'expired',
      days_left: -1,
    });
    expect(documentStatus('2026-12-13', '2026-12-13').status).toBe('expiring');
    expect(documentStatus('2027-06-30', '2026-12-13').status).toBe('valid');
  });

  it('blocks exactly the documents that expire before the date (property)', () => {
    const offset = fc.integer({ min: -30, max: 30 });
    fc.assert(
      fc.property(offset, offset, offset, (l, r, i) => {
        const today = '2026-12-13';
        const docs = { licence: addDays(today, l), registration: addDays(today, r), insurance: addDays(today, i) };
        const blocked = evaluateDocuments(docs, today).map((doc) => doc.type);
        const expected = (['licence', 'registration', 'insurance'] as const).filter((type) => docs[type] < today);
        return JSON.stringify(blocked) === JSON.stringify(expected);
      }),
    );
  });
});
