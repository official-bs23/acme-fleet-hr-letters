import { sql } from 'drizzle-orm';
import { boolean, date, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { uuidv7 } from '../common/ids';

const id = () =>
  uuid('id')
    .primaryKey()
    .$defaultFn(() => uuidv7());
const createdAt = () => timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow();
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow()
    .$onUpdateFn(() => new Date());
const companyId = () =>
  uuid('company_id')
    .notNull()
    .references(() => companies.id);
const day = (name: string) => date(name, { mode: 'string' });
const instant = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const companies = pgTable('companies', {
  id: id(),
  name: text('name').notNull(),
  code: text('code').notNull().unique('uq_companies_code'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const users = pgTable('users', {
  id: id(),
  companyId: companyId(),
  email: text('email').notNull().unique('uq_users_email'),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['fleet_manager', 'hr_officer', 'driver'] }).notNull(),
  preferredLanguage: text('preferred_language', { enum: ['en', 'bn'] })
    .notNull()
    .default('en'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const refreshTokens = pgTable('refresh_tokens', {
  id: id(),
  companyId: companyId(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id),
  tokenHash: text('token_hash').notNull().unique('uq_refresh_tokens_token_hash'),
  expiresAt: instant('expires_at').notNull(),
  revokedAt: instant('revoked_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const drivers = pgTable(
  'drivers',
  {
    id: id(),
    companyId: companyId(),
    userId: uuid('user_id')
      .references(() => users.id)
      .unique('uq_drivers_user_id'),
    fullName: text('full_name').notNull(),
    fullNameBn: text('full_name_bn'),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    licenceNumber: text('licence_number').notNull(),
    licenceExpiresOn: day('licence_expires_on').notNull(),
    preferredLanguage: text('preferred_language', { enum: ['en', 'bn'] })
      .notNull()
      .default('en'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('uq_drivers_company_licence').on(table.companyId, table.licenceNumber)],
);

export const trucks = pgTable(
  'trucks',
  {
    id: id(),
    companyId: companyId(),
    registrationNumber: text('registration_number').notNull(),
    registrationExpiresOn: day('registration_expires_on').notNull(),
    insuranceExpiresOn: day('insurance_expires_on').notNull(),
    status: text('status', { enum: ['active', 'retired'] })
      .notNull()
      .default('active'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('uq_trucks_company_registration').on(table.companyId, table.registrationNumber)],
);

export const assignments = pgTable(
  'assignments',
  {
    id: id(),
    companyId: companyId(),
    driverId: uuid('driver_id')
      .notNull()
      .references(() => drivers.id),
    truckId: uuid('truck_id')
      .notNull()
      .references(() => trucks.id),
    startsOn: day('starts_on').notNull(),
    endsOn: day('ends_on').notNull(),
    status: text('status', { enum: ['active', 'cancelled', 'ended'] })
      .notNull()
      .default('active'),
    assignedBy: uuid('assigned_by')
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('idx_assignments_driver_dates').on(table.companyId, table.driverId, table.startsOn, table.endsOn),
    index('idx_assignments_truck_dates').on(table.companyId, table.truckId, table.startsOn, table.endsOn),
  ],
);

export const trips = pgTable(
  'trips',
  {
    id: id(),
    companyId: companyId(),
    assignmentId: uuid('assignment_id')
      .notNull()
      .references(() => assignments.id),
    driverId: uuid('driver_id')
      .notNull()
      .references(() => drivers.id),
    truckId: uuid('truck_id')
      .notNull()
      .references(() => trucks.id),
    origin: text('origin').notNull(),
    destination: text('destination').notNull(),
    status: text('status', { enum: ['in_progress', 'completed', 'cancelled'] })
      .notNull()
      .default('in_progress'),
    startedAt: instant('started_at').notNull(),
    completedAt: instant('completed_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('uq_trips_driver_in_progress')
      .on(table.driverId)
      .where(sql`${table.status} = 'in_progress'`),
    uniqueIndex('uq_trips_truck_in_progress')
      .on(table.truckId)
      .where(sql`${table.status} = 'in_progress'`),
    index('idx_trips_company_started').on(table.companyId, table.startedAt),
  ],
);

export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    id: id(),
    companyId: companyId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    key: uuid('key').notNull(),
    method: text('method').notNull(),
    path: text('path').notNull(),
    requestHash: text('request_hash').notNull(),
    responseStatus: integer('response_status'),
    responseBody: jsonb('response_body'),
    expiresAt: instant('expires_at').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('uq_idempotency_keys_user_key').on(table.userId, table.key)],
);

export const complianceBlocks = pgTable(
  'compliance_blocks',
  {
    id: id(),
    companyId: companyId(),
    driverId: uuid('driver_id')
      .notNull()
      .references(() => drivers.id),
    truckId: uuid('truck_id')
      .notNull()
      .references(() => trucks.id),
    action: text('action', { enum: ['assignment', 'trip_start'] }).notNull(),
    reasons: jsonb('reasons').notNull(),
    occurredAt: instant('occurred_at').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('idx_compliance_blocks_driver').on(table.companyId, table.driverId, table.occurredAt)],
);

export const letterTemplates = pgTable(
  'letter_templates',
  {
    id: id(),
    companyId: companyId(),
    code: text('code').notNull(),
    letterType: text('letter_type').notNull(),
    subjectEn: text('subject_en').notNull(),
    bodyEn: text('body_en').notNull(),
    subjectBn: text('subject_bn').notNull(),
    bodyBn: text('body_bn').notNull(),
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('uq_letter_templates_company_code').on(table.companyId, table.code)],
);

export const letterRules = pgTable(
  'letter_rules',
  {
    id: id(),
    companyId: companyId(),
    templateId: uuid('template_id')
      .notNull()
      .references(() => letterTemplates.id),
    name: text('name').notNull(),
    letterType: text('letter_type').notNull(),
    trigger: text('trigger').notNull(),
    conditions: jsonb('conditions').notNull(),
    cooldownWorkingDays: integer('cooldown_working_days').notNull().default(5),
    isActive: boolean('is_active').notNull().default(false),
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('uq_letter_rules_active')
      .on(table.companyId, table.letterType, table.trigger)
      .where(sql`${table.isActive}`),
  ],
);

export const letters = pgTable(
  'letters',
  {
    id: id(),
    companyId: companyId(),
    driverId: uuid('driver_id')
      .notNull()
      .references(() => drivers.id),
    ruleId: uuid('rule_id').references(() => letterRules.id),
    templateId: uuid('template_id')
      .notNull()
      .references(() => letterTemplates.id),
    templateVersion: integer('template_version').notNull(),
    letterType: text('letter_type').notNull(),
    subjectKey: text('subject_key').notNull(),
    dedupeKey: text('dedupe_key').notNull(),
    language: text('language', { enum: ['en', 'bn'] }).notNull(),
    subject: text('subject').notNull(),
    body: text('body').notNull(),
    status: text('status', { enum: ['queued', 'sent', 'failed'] })
      .notNull()
      .default('queued'),
    readAt: instant('read_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('idx_letters_dedupe').on(table.companyId, table.dedupeKey, table.createdAt),
    index('idx_letters_driver').on(table.companyId, table.driverId, table.createdAt),
  ],
);

export const mailOutbox = pgTable(
  'mail_outbox',
  {
    id: id(),
    companyId: companyId(),
    letterId: uuid('letter_id')
      .notNull()
      .references(() => letters.id),
    toEmail: text('to_email').notNull(),
    status: text('status', { enum: ['pending', 'sent', 'failed'] })
      .notNull()
      .default('pending'),
    attempts: integer('attempts').notNull().default(0),
    nextAttemptAt: instant('next_attempt_at').notNull(),
    lastErrorCode: text('last_error_code'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('idx_mail_outbox_due').on(table.status, table.nextAttemptAt)],
);
