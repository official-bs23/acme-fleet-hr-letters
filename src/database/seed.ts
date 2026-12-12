import argon2 from 'argon2';
import { count } from 'drizzle-orm';
import { addDays, IsoDate } from '../common/dates';
import { Language } from '../common/language';
import { Database } from './database';
import {
  assignments,
  companies,
  drivers,
  letterRules,
  letters,
  letterTemplates,
  mailOutbox,
  trips,
  trucks,
  users,
} from './schema';

/** Invented demo data only: no real people, companies, numbers or addresses. */
const COMPANIES = [
  { code: 'dhaka-movers', name: 'Dhaka Movers Ltd (demo)' },
  { code: 'karnaphuli-haulage', name: 'Karnaphuli Haulage (demo)' },
  { code: 'sylhet-freight', name: 'Sylhet Freight Co (demo)' },
];

const DRIVERS: { en: string; bn: string; language: Language; licenceInDays: number }[] = [
  { en: 'Abdul Karim', bn: 'আবদুল করিম', language: 'bn', licenceInDays: 400 },
  { en: 'Rahim Uddin', bn: 'রহিম উদ্দিন', language: 'bn', licenceInDays: 10 },
  { en: 'Nasrin Akter', bn: 'নাসরিন আক্তার', language: 'bn', licenceInDays: 0 },
  { en: 'Tanvir Hasan', bn: 'তানভীর হাসান', language: 'en', licenceInDays: -3 },
  { en: 'Farhana Islam', bn: 'ফারহানা ইসলাম', language: 'en', licenceInDays: 200 },
  { en: 'Jamal Hossain', bn: 'জামাল হোসেন', language: 'en', licenceInDays: 25 },
];

/** Valid, expiring today, expiring soon and expired documents. */
const TRUCKS = [
  { registrationInDays: 300, insuranceInDays: 250 },
  { registrationInDays: 0, insuranceInDays: 120 },
  { registrationInDays: 180, insuranceInDays: 7 },
  { registrationInDays: 90, insuranceInDays: -5 },
];

const TEMPLATES = [
  {
    code: 'licence-expiry-warning',
    letterType: 'licence_expiry_warning',
    subjectEn: 'Your driving licence expires on {{document.expires_on}}',
    bodyEn:
      'Dear {{driver.full_name}},\n\nYour driving licence {{driver.licence_number}} expires on {{document.expires_on}}. ' +
      'Please renew it and show the new licence to your fleet manager.\n\n{{company.name}} HR, {{letter.date}}',
    subjectBn: 'আপনার ড্রাইভিং লাইসেন্সের মেয়াদ {{document.expires_on}} তারিখে শেষ হবে',
    bodyBn:
      'প্রিয় {{driver.full_name}},\n\nআপনার ড্রাইভিং লাইসেন্স {{driver.licence_number}} এর মেয়াদ {{document.expires_on}} তারিখে শেষ হবে। ' +
      'অনুগ্রহ করে নবায়ন করে নতুন লাইসেন্সটি ফ্লিট ম্যানেজারকে দেখান।\n\n{{company.name}} এইচআর, {{letter.date}}',
  },
  {
    code: 'blocked-attempts-warning',
    letterType: 'blocked_attempts_warning',
    subjectEn: 'Warning: {{blocked.count}} blocked trip starts',
    bodyEn:
      'Dear {{driver.full_name}},\n\nYour trip start was blocked {{blocked.count}} times this week because a document had expired. ' +
      'Please contact HR before your next trip.\n\n{{company.name}} HR, {{letter.date}}',
    subjectBn: 'সতর্কতা: {{blocked.count}} বার যাত্রা শুরু আটকানো হয়েছে',
    bodyBn:
      'প্রিয় {{driver.full_name}},\n\nকাগজের মেয়াদ শেষ হওয়ায় এই সপ্তাহে আপনার যাত্রা {{blocked.count}} বার আটকানো হয়েছে। ' +
      'পরবর্তী যাত্রার আগে এইচআর এর সাথে যোগাযোগ করুন।\n\n{{company.name}} এইচআর, {{letter.date}}',
  },
];

export interface SeedResult {
  seeded: boolean;
  companies: number;
}

/** Fills an empty database with demo data dated around `today` (Dhaka). Does nothing if data exists. */
export async function seed(db: Database, password: string, today: IsoDate, now: Date): Promise<SeedResult> {
  const [{ total }] = await db.select({ total: count() }).from(companies);
  if (total > 0) return { seeded: false, companies: total };
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  await db.transaction(async (tx) => {
    for (const [index, demo] of COMPANIES.entries()) {
      const [company] = await tx.insert(companies).values({ code: demo.code, name: demo.name }).returning();
      const domain = `${demo.code}.example`;
      const [manager] = await tx
        .insert(users)
        .values({ companyId: company.id, email: `manager@${domain}`, passwordHash, role: 'fleet_manager' })
        .returning();
      await tx.insert(users).values({
        companyId: company.id,
        email: `hr@${domain}`,
        passwordHash,
        role: 'hr_officer',
        preferredLanguage: 'bn',
      });
      const driverRows = [];
      for (const [n, person] of DRIVERS.entries()) {
        const email = `driver${n + 1}@${domain}`;
        const [user] = await tx
          .insert(users)
          .values({ companyId: company.id, email, passwordHash, role: 'driver', preferredLanguage: person.language })
          .returning();
        const [driver] = await tx
          .insert(drivers)
          .values({
            companyId: company.id,
            userId: user.id,
            fullName: person.en,
            fullNameBn: person.bn,
            email,
            phone: `+880170000${index}${String(n + 1).padStart(3, '0')}`,
            licenceNumber: `DEMO-${index + 1}${String(n + 1).padStart(6, '0')}`,
            licenceExpiresOn: addDays(today, person.licenceInDays),
            preferredLanguage: person.language,
          })
          .returning();
        driverRows.push(driver);
      }
      const truckRows = [];
      for (const [n, truck] of TRUCKS.entries()) {
        const [row] = await tx
          .insert(trucks)
          .values({
            companyId: company.id,
            registrationNumber: `DEMO-TA-${index + 1}${n + 1}-${1000 + n}`,
            registrationExpiresOn: addDays(today, truck.registrationInDays),
            insuranceExpiresOn: addDays(today, truck.insuranceInDays),
          })
          .returning();
        truckRows.push(row);
      }
      const [assignment] = await tx
        .insert(assignments)
        .values({
          companyId: company.id,
          driverId: driverRows[0].id,
          truckId: truckRows[0].id,
          startsOn: today,
          endsOn: addDays(today, 6),
          assignedBy: manager.id,
        })
        .returning();
      await tx.insert(assignments).values({
        companyId: company.id,
        driverId: driverRows[4].id,
        truckId: truckRows[2].id,
        startsOn: today,
        endsOn: addDays(today, 3),
        assignedBy: manager.id,
      });
      await tx.insert(trips).values({
        companyId: company.id,
        assignmentId: assignment.id,
        driverId: driverRows[0].id,
        truckId: truckRows[0].id,
        origin: 'Demo Depot A',
        destination: 'Demo Warehouse B',
        status: 'completed',
        startedAt: new Date(now.getTime() - 3 * 3_600_000),
        completedAt: new Date(now.getTime() - 3_600_000),
      });
      const templateRows = [];
      for (const template of TEMPLATES) {
        const [row] = await tx
          .insert(letterTemplates)
          .values({ companyId: company.id, ...template })
          .returning();
        templateRows.push(row);
      }
      const [licenceRule] = await tx
        .insert(letterRules)
        .values({
          companyId: company.id,
          templateId: templateRows[0].id,
          name: 'Licence expires within 30 days',
          letterType: 'licence_expiry_warning',
          trigger: 'driver_licence_expiry',
          conditions: { all: [{ fact: 'days_until_expiry', op: 'lte', value: 30 }] },
          cooldownWorkingDays: 5,
          isActive: true,
        })
        .returning();
      await tx.insert(letterRules).values({
        companyId: company.id,
        templateId: templateRows[1].id,
        name: 'Three blocked trip starts in a week',
        letterType: 'blocked_attempts_warning',
        trigger: 'blocked_attempts',
        conditions: { all: [{ fact: 'blocked_count', op: 'gte', value: 3 }] },
        cooldownWorkingDays: 5,
        isActive: true,
      });
      const sample = driverRows[1];
      const [letter] = await tx
        .insert(letters)
        .values({
          companyId: company.id,
          driverId: sample.id,
          ruleId: licenceRule.id,
          templateId: templateRows[0].id,
          templateVersion: 1,
          letterType: 'licence_expiry_warning',
          subjectKey: `licence:${sample.id}`,
          dedupeKey: `${company.id}:${sample.id}:licence_expiry_warning:licence:${sample.id}`,
          language: 'bn',
          subject: 'আপনার ড্রাইভিং লাইসেন্সের মেয়াদ শীঘ্রই শেষ হবে',
          body: `প্রিয় ${sample.fullNameBn},\n\nআপনার ড্রাইভিং লাইসেন্স ${sample.licenceNumber} এর মেয়াদ শীঘ্রই শেষ হবে।`,
          status: 'sent',
          createdAt: new Date(now.getTime() - 7 * 86_400_000),
        })
        .returning();
      await tx.insert(mailOutbox).values({
        companyId: company.id,
        letterId: letter.id,
        toEmail: sample.email,
        status: 'sent',
        attempts: 1,
        nextAttemptAt: letter.createdAt,
      });
    }
  });
  return { seeded: true, companies: COMPANIES.length };
}
