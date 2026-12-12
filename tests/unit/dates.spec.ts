import fc from 'fast-check';
import {
  addDays,
  addWorkingDays,
  daysBetween,
  dhakaStartOfDay,
  isIsoDate,
  isWorkingDay,
  subtractWorkingDays,
  toDhakaDate,
  workingDaysBetween,
} from '../../src/common/dates';

const isoDate = fc
  .date({ min: new Date('2020-01-01T00:00:00Z'), max: new Date('2035-12-31T00:00:00Z'), noInvalidDate: true })
  .map((d) => d.toISOString().slice(0, 10));

describe('Dhaka dates and working days', () => {
  it('converts an instant to the Dhaka calendar date', () => {
    expect(toDhakaDate(new Date('2026-12-13T17:59:59Z'))).toBe('2026-12-13');
    expect(toDhakaDate(new Date('2026-12-13T18:00:00Z'))).toBe('2026-12-14');
    expect(dhakaStartOfDay('2026-12-14').toISOString()).toBe('2026-12-13T18:00:00.000Z');
  });

  it('treats Friday and Saturday as the weekend', () => {
    expect(['2026-12-11', '2026-12-12'].map(isWorkingDay)).toEqual([false, false]);
    expect(['2026-12-13', '2026-12-14', '2026-12-17'].map(isWorkingDay)).toEqual([true, true, true]);
  });

  it('counts working days between two dates', () => {
    expect(workingDaysBetween('2026-12-10', '2026-12-13')).toBe(1);
    expect(workingDaysBetween('2026-12-06', '2026-12-13')).toBe(5);
    expect(workingDaysBetween('2026-12-13', '2026-12-13')).toBe(0);
    expect(addWorkingDays('2026-12-10', 1)).toBe('2026-12-13');
    expect(subtractWorkingDays('2026-12-13', 5)).toBe('2026-12-07');
  });

  it('validates real calendar dates only', () => {
    expect(['2026-02-28', '2028-02-29'].map(isIsoDate)).toEqual([true, true]);
    expect(['2026-02-29', '2026-13-01', '13-12-2026', 20261213, null].map(isIsoDate)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it('lands on a working day exactly n working days later (property)', () => {
    fc.assert(
      fc.property(isoDate, fc.integer({ min: 1, max: 60 }), (date, n) => {
        const result = addWorkingDays(date, n);
        return isWorkingDay(result) && workingDaysBetween(date, result) === n && result > date;
      }),
    );
  });

  it('round-trips addDays and daysBetween (property)', () => {
    fc.assert(
      fc.property(isoDate, fc.integer({ min: -400, max: 400 }), (date, n) => daysBetween(date, addDays(date, n)) === n),
    );
  });

  it('covers exactly n working days when counting back (property)', () => {
    fc.assert(
      fc.property(isoDate, fc.integer({ min: 1, max: 30 }), (date, n) => {
        const start = subtractWorkingDays(date, n);
        const covered = workingDaysBetween(addDays(start, -1), date);
        return isWorkingDay(start) && covered === n;
      }),
    );
  });
});
