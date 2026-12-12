import fc from 'fast-check';
import {
  buildDedupeKey,
  Condition,
  cooldownEndsOn,
  evaluateConditions,
  OPERATORS,
  validateConditions,
} from '../../src/letter-rules/rule-logic';

describe('letter rules as data', () => {
  it('accepts a valid condition list', () => {
    expect(
      validateConditions('driver_licence_expiry', { all: [{ fact: 'days_until_expiry', op: 'lte', value: 30 }] }),
    ).toEqual([]);
    expect(
      validateConditions('blocked_attempts', { all: [{ fact: 'driver_language', op: 'eq', value: 'bn' }] }),
    ).toEqual([]);
  });

  it('names each bad part of a condition list', () => {
    expect(validateConditions('driver_licence_expiry', null)).toEqual([{ field: 'conditions', code: 'INVALID' }]);
    expect(validateConditions('driver_licence_expiry', { all: [], extra: 1 })).toEqual(
      expect.arrayContaining([{ field: 'conditions.extra', code: 'UNKNOWN_FIELD' }]),
    );
    expect(validateConditions('driver_licence_expiry', { all: [{ fact: 'days_until_expiry', op: 'lte' }] })).toEqual([
      { field: 'conditions.all[0].value', code: 'REQUIRED' },
    ]);
    expect(
      validateConditions('blocked_attempts', { all: [{ fact: 'driver_language', op: 'eq', value: 'fr' }] }),
    ).toEqual([{ field: 'conditions.all[0].value', code: 'INVALID', meta: { type: 'language' } }]);
    expect(
      validateConditions('truck_insurance_expiry', { all: [{ fact: 'days_until_expiry', op: 'lte', value: 1.5 }] }),
    ).toEqual([{ field: 'conditions.all[0].value', code: 'INVALID' }]);
  });

  it('builds the dedupe key from company, driver, letter type and subject', () => {
    expect(buildDedupeKey('c', 'd', 'licence_expiry_warning', 'licence:d')).toBe(
      'c:d:licence_expiry_warning:licence:d',
    );
  });

  it('ends the cool-down after the given working days', () => {
    expect(cooldownEndsOn('2026-12-10', 1)).toBe('2026-12-13');
    expect(cooldownEndsOn('2026-12-09', 5)).toBe('2026-12-16');
  });

  it('matches only when every condition holds (property)', () => {
    const condition = fc.record({
      fact: fc.constant('days_until_expiry'),
      op: fc.constantFrom(...OPERATORS),
      value: fc.integer({ min: -50, max: 50 }),
    }) as fc.Arbitrary<Condition>;
    const oracle = (actual: number, { op, value }: Condition) =>
      ({
        eq: actual === value,
        ne: actual !== value,
        lt: actual < Number(value),
        lte: actual <= Number(value),
        gt: actual > Number(value),
        gte: actual >= Number(value),
      })[op];
    fc.assert(
      fc.property(
        fc.array(condition, { minLength: 1, maxLength: 10 }),
        fc.integer({ min: -50, max: 50 }),
        (all, days) => {
          return evaluateConditions({ all }, { days_until_expiry: days }) === all.every((c) => oracle(days, c));
        },
      ),
    );
  });

  it('never matches a fact that is missing', () => {
    expect(evaluateConditions({ all: [{ fact: 'blocked_count', op: 'gte', value: 0 }] }, {})).toBe(false);
  });
});
