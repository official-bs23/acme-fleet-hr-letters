import argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import { CallerContext, Role } from '../../src/common/caller-context';
import { uuidv7 } from '../../src/common/ids';
import { Language } from '../../src/common/language';
import {
  assignments,
  companies,
  complianceBlocks,
  drivers,
  letterRules,
  letterTemplates,
  trucks,
  users,
} from '../../src/database/schema';
import { TestApp } from './test-app';

export const TEST_PASSWORD = 'correct-horse-battery-staple';
let passwordHash: Promise<string> | undefined;
const hashOnce = () => (passwordHash ??= argon2.hash(TEST_PASSWORD, { type: argon2.argon2id }));

export interface StaffUser {
  id: string;
  email: string;
  token: string;
  caller: CallerContext;
}

export interface TestCompany {
  id: string;
  name: string;
  manager: StaffUser;
  hr: StaffUser;
}

let sequence = 0;
const next = () => {
  sequence += 1;
  return sequence;
};

export async function createUser(
  t: TestApp,
  companyId: string,
  role: Role,
  language: Language = 'en',
): Promise<StaffUser> {
  const email = `${role}.${next()}@example.test`;
  const [user] = await t.db
    .insert(users)
    .values({ companyId, email, passwordHash: await hashOnce(), role, preferredLanguage: language })
    .returning();
  const caller: CallerContext = { userId: user.id, companyId, role, driverId: null, language };
  return { id: user.id, email, token: t.tokenFor(caller), caller };
}

export async function createCompany(t: TestApp, name = `Company ${next()}`): Promise<TestCompany> {
  const [company] = await t.db
    .insert(companies)
    .values({ name, code: `c${next()}` })
    .returning();
  return {
    id: company.id,
    name,
    manager: await createUser(t, company.id, 'fleet_manager'),
    hr: await createUser(t, company.id, 'hr_officer'),
  };
}

export interface DriverOptions {
  fullName?: string;
  fullNameBn?: string | null;
  licenceExpiresOn?: string;
  language?: Language;
  withLogin?: boolean;
}

export interface TestDriver {
  id: string;
  userId: string | null;
  token: string;
  caller: CallerContext;
}

export async function createDriver(t: TestApp, companyId: string, options: DriverOptions = {}): Promise<TestDriver> {
  const n = next();
  const language = options.language ?? 'en';
  let userId: string | null = null;
  if (options.withLogin !== false) {
    const [user] = await t.db
      .insert(users)
      .values({
        companyId,
        email: `driver.${n}@example.test`,
        passwordHash: await hashOnce(),
        role: 'driver',
        preferredLanguage: language,
      })
      .returning();
    userId = user.id;
  }
  const [driver] = await t.db
    .insert(drivers)
    .values({
      companyId,
      userId,
      fullName: options.fullName ?? `Driver ${n}`,
      fullNameBn: options.fullNameBn ?? null,
      email: `driver.${n}@example.test`,
      phone: `+88017110${String(n).padStart(5, '0')}`,
      licenceNumber: `DK-${String(n).padStart(8, '0')}`,
      licenceExpiresOn: options.licenceExpiresOn ?? '2027-12-31',
      preferredLanguage: language,
    })
    .returning();
  const caller: CallerContext = {
    userId: userId ?? uuidv7(),
    companyId,
    role: 'driver',
    driverId: driver.id,
    language,
  };
  return { id: driver.id, userId, token: t.tokenFor(caller), caller };
}

export async function createTruck(
  t: TestApp,
  companyId: string,
  options: { registrationExpiresOn?: string; insuranceExpiresOn?: string } = {},
): Promise<string> {
  const [truck] = await t.db
    .insert(trucks)
    .values({
      companyId,
      registrationNumber: `DHAKA-TA-${next()}`,
      registrationExpiresOn: options.registrationExpiresOn ?? '2027-12-31',
      insuranceExpiresOn: options.insuranceExpiresOn ?? '2027-12-31',
    })
    .returning();
  return truck.id;
}

export async function createAssignment(
  t: TestApp,
  company: TestCompany,
  driverId: string,
  truckId: string,
  startsOn = '2026-12-13',
  endsOn = '2026-12-17',
): Promise<string> {
  const [row] = await t.db
    .insert(assignments)
    .values({ companyId: company.id, driverId, truckId, startsOn, endsOn, assignedBy: company.manager.id })
    .returning();
  return row.id;
}

export const TEMPLATE_INPUT = {
  code: 'licence-expiry-warning',
  letter_type: 'licence_expiry_warning',
  subject_en: 'Your driving licence expires on {{document.expires_on}}',
  body_en: 'Dear {{driver.full_name}},\nYour licence {{driver.licence_number}} expires on {{document.expires_on}}.',
  subject_bn: 'আপনার ড্রাইভিং লাইসেন্সের মেয়াদ {{document.expires_on}} তারিখে শেষ হবে',
  body_bn:
    'প্রিয় {{driver.full_name}},\nআপনার লাইসেন্স {{driver.licence_number}} এর মেয়াদ {{document.expires_on}} তারিখে শেষ হবে।',
};

export async function createTemplate(t: TestApp, companyId: string, overrides: Partial<typeof TEMPLATE_INPUT> = {}) {
  const input = { ...TEMPLATE_INPUT, code: `tpl-${next()}`, ...overrides };
  const [row] = await t.db
    .insert(letterTemplates)
    .values({
      companyId,
      code: input.code,
      letterType: input.letter_type,
      subjectEn: input.subject_en,
      bodyEn: input.body_en,
      subjectBn: input.subject_bn,
      bodyBn: input.body_bn,
    })
    .returning();
  return row;
}

export async function createRule(
  t: TestApp,
  companyId: string,
  templateId: string,
  options: {
    trigger?: string;
    letterType?: string;
    conditions?: object;
    cooldown?: number;
    active?: boolean;
  } = {},
) {
  const [row] = await t.db
    .insert(letterRules)
    .values({
      companyId,
      templateId,
      name: `Rule ${next()}`,
      letterType: options.letterType ?? 'licence_expiry_warning',
      trigger: options.trigger ?? 'driver_licence_expiry',
      conditions: options.conditions ?? { all: [{ fact: 'days_until_expiry', op: 'lte', value: 30 }] },
      cooldownWorkingDays: options.cooldown ?? 5,
      isActive: options.active ?? true,
    })
    .returning();
  return row;
}

export async function recordBlocks(t: TestApp, companyId: string, driverId: string, truckId: string, times: string[]) {
  for (const at of times) {
    await t.db.insert(complianceBlocks).values({
      companyId,
      driverId,
      truckId,
      action: 'trip_start',
      reasons: [{ type: 'licence', reason: 'EXPIRED' }],
      occurredAt: new Date(at),
    });
  }
}

export async function driverEmail(t: TestApp, driverId: string): Promise<string> {
  const [row] = await t.db.select({ email: drivers.email }).from(drivers).where(eq(drivers.id, driverId));
  return row.email;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
export const newKey = () => uuidv7();
