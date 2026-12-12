import Ajv, { ErrorObject } from 'ajv';
import { addWorkingDays, IsoDate } from '../common/dates';
import { FieldError } from '../common/errors';

export const TRIGGERS = [
  'driver_licence_expiry',
  'truck_registration_expiry',
  'truck_insurance_expiry',
  'blocked_attempts',
] as const;
export type Trigger = (typeof TRIGGERS)[number];

export const OPERATORS = ['eq', 'ne', 'lt', 'lte', 'gt', 'gte'] as const;
export type Operator = (typeof OPERATORS)[number];
const EQUALITY_OPERATORS: readonly Operator[] = ['eq', 'ne'];

export const MAX_CONDITIONS = 10;

type FactType = 'integer' | 'boolean' | 'language';
const EXPIRY_FACTS: Record<string, FactType> = {
  days_until_expiry: 'integer',
  is_expired: 'boolean',
  driver_language: 'language',
};

/** Facts a rule may test, per trigger. Nothing else can be referenced. */
export const FACTS: Record<Trigger, Record<string, FactType>> = {
  driver_licence_expiry: EXPIRY_FACTS,
  truck_registration_expiry: EXPIRY_FACTS,
  truck_insurance_expiry: EXPIRY_FACTS,
  blocked_attempts: { blocked_count: 'integer', driver_language: 'language' },
};

export type FactValue = number | boolean | string;
export type Facts = Record<string, FactValue>;

export interface Condition {
  fact: string;
  op: Operator;
  value: FactValue;
}

export interface Conditions {
  all: Condition[];
}

const CONDITIONS_SCHEMA = {
  type: 'object',
  required: ['all'],
  additionalProperties: false,
  properties: {
    all: {
      type: 'array',
      minItems: 1,
      maxItems: MAX_CONDITIONS,
      items: {
        type: 'object',
        required: ['fact', 'op', 'value'],
        additionalProperties: false,
        properties: {
          fact: { type: 'string' },
          op: { type: 'string', enum: [...OPERATORS] },
          value: { type: ['integer', 'boolean', 'string'] },
        },
      },
    },
  },
} as const;

const ajv = new Ajv({ allErrors: true, strict: true, allowUnionTypes: true });
const validateShape = ajv.compile(CONDITIONS_SCHEMA);

/** "/all/0/fact" becomes "conditions.all[0].fact". */
function fieldPath(error: ErrorObject): string {
  const parts = error.instancePath.split('/').filter(Boolean);
  if (error.keyword === 'required') parts.push(String(error.params.missingProperty));
  if (error.keyword === 'additionalProperties') parts.push(String(error.params.additionalProperty));
  return parts.reduce((path, part) => (/^\d+$/.test(part) ? `${path}[${part}]` : `${path}.${part}`), 'conditions');
}

function shapeErrorCode(error: ErrorObject): FieldError['code'] {
  if (error.keyword === 'required') return 'REQUIRED';
  if (error.keyword === 'additionalProperties') return 'UNKNOWN_FIELD';
  if (error.keyword === 'maxItems') return 'TOO_LONG';
  if (error.keyword === 'enum') return 'NOT_ALLOWED';
  return 'INVALID';
}

function valueMatchesType(value: FactValue, type: FactType): boolean {
  if (type === 'integer') return Number.isInteger(value);
  if (type === 'boolean') return typeof value === 'boolean';
  return value === 'en' || value === 'bn';
}

function checkCondition(trigger: Trigger, condition: Condition, index: number): FieldError[] {
  const path = `conditions.all[${index}]`;
  const type = FACTS[trigger][condition.fact];
  if (!type) return [{ field: `${path}.fact`, code: 'NOT_ALLOWED', meta: { trigger } }];
  const errors: FieldError[] = [];
  if (type !== 'integer' && !EQUALITY_OPERATORS.includes(condition.op)) {
    errors.push({ field: `${path}.op`, code: 'NOT_ALLOWED' });
  }
  if (!valueMatchesType(condition.value, type))
    errors.push({ field: `${path}.value`, code: 'INVALID', meta: { type } });
  return errors;
}

function isConditionLike(value: unknown): value is Condition {
  const candidate = value as Partial<Condition> | null;
  return !!candidate && typeof candidate === 'object' && typeof candidate.fact === 'string' && 'value' in candidate;
}

/** Every problem with a rule's conditions, one entry per bad field. Empty means valid. */
export function validateConditions(trigger: Trigger, conditions: unknown): FieldError[] {
  const shapeErrors: FieldError[] = validateShape(conditions)
    ? []
    : (validateShape.errors ?? []).map((error) => ({ field: fieldPath(error), code: shapeErrorCode(error) }));
  const items = (conditions as Partial<Conditions> | null)?.all;
  const meaningErrors = (Array.isArray(items) ? items.slice(0, MAX_CONDITIONS) : []).flatMap((condition, index) =>
    isConditionLike(condition) ? checkCondition(trigger, condition, index) : [],
  );
  const reported = new Set(shapeErrors.map((error) => error.field));
  return [...shapeErrors, ...meaningErrors.filter((error) => !reported.has(error.field))];
}

function compare(actual: FactValue, op: Operator, expected: FactValue): boolean {
  switch (op) {
    case 'eq':
      return actual === expected;
    case 'ne':
      return actual !== expected;
    case 'lt':
      return actual < expected;
    case 'lte':
      return actual <= expected;
    case 'gt':
      return actual > expected;
    case 'gte':
      return actual >= expected;
  }
}

/** True when every condition holds. Conditions are data compared to facts; nothing is executed. */
export function evaluateConditions(conditions: Conditions, facts: Facts): boolean {
  return conditions.all.every((condition) => {
    const actual = facts[condition.fact];
    return actual !== undefined && compare(actual, condition.op, condition.value);
  });
}

/** Letters with the same key are the same letter, whichever rule produced them. */
export function buildDedupeKey(companyId: string, driverId: string, letterType: string, subjectKey: string): string {
  return `${companyId}:${driverId}:${letterType}:${subjectKey}`;
}

/** First Dhaka date on which the same letter may be sent again. */
export function cooldownEndsOn(lastSentOn: IsoDate, cooldownWorkingDays: number): IsoDate {
  return addWorkingDays(lastSentOn, cooldownWorkingDays);
}
