import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, ilike, or } from 'drizzle-orm';
import { PasswordService } from '../auth/passwords';
import { CallerContext } from '../common/caller-context';
import { conflict, isUniqueViolation, notFound } from '../common/errors';
import { orderBy, Page, pageWindow, searchPattern, toPage } from '../common/pagination';
import { inCompany } from '../common/tenancy';
import { DATABASE, Database, Executor } from '../database/database';
import { drivers, users } from '../database/schema';
import { CreateDriverDto, ListDriversQuery, UpdateDriverDto } from './drivers.dto';

export type DriverRow = typeof drivers.$inferSelect;

export function toDriverView(driver: DriverRow) {
  return {
    id: driver.id,
    full_name: driver.fullName,
    full_name_bn: driver.fullNameBn,
    email: driver.email,
    phone: driver.phone,
    licence_number: driver.licenceNumber,
    licence_expires_on: driver.licenceExpiresOn,
    preferred_language: driver.preferredLanguage,
    has_app_access: driver.userId !== null,
    created_at: driver.createdAt,
    updated_at: driver.updatedAt,
  };
}

export type DriverView = ReturnType<typeof toDriverView>;

const SORTABLE = {
  created_at: drivers.createdAt,
  full_name: drivers.fullName,
  licence_expires_on: drivers.licenceExpiresOn,
};

function duplicateError(error: unknown): Error {
  if (isUniqueViolation(error, 'uq_users_email'))
    return conflict('DUPLICATE', [{ field: 'email', code: 'ALREADY_EXISTS' }]);
  if (isUniqueViolation(error, 'uq_drivers_company_licence')) {
    return conflict('DUPLICATE', [{ field: 'licence_number', code: 'ALREADY_EXISTS' }]);
  }
  return error as Error;
}

@Injectable()
export class DriversService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly passwords: PasswordService,
  ) {}

  async list(ctx: CallerContext, query: ListDriversQuery): Promise<Page<DriverView>> {
    const pattern = query.q ? searchPattern(query.q) : undefined;
    const where = inCompany(
      drivers,
      ctx,
      pattern
        ? or(
            ilike(drivers.fullName, pattern),
            ilike(drivers.fullNameBn, pattern),
            ilike(drivers.licenceNumber, pattern),
          )
        : undefined,
      query.preferred_language ? eq(drivers.preferredLanguage, query.preferred_language) : undefined,
    );
    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(drivers)
        .where(where)
        .orderBy(orderBy(query.sort, SORTABLE, '-created_at'), drivers.id)
        .limit(pageWindow(query).limit)
        .offset(pageWindow(query).offset),
      this.db.select({ total: count() }).from(drivers).where(where),
    ]);
    return toPage(rows.map(toDriverView), total, query);
  }

  async get(ctx: CallerContext, id: string): Promise<DriverView> {
    return toDriverView(await this.find(this.db, ctx, id));
  }

  /** Loads a driver of the caller's company or answers 404. */
  async find(executor: Executor, ctx: Pick<CallerContext, 'companyId'>, id: string): Promise<DriverRow> {
    const [driver] = await executor
      .select()
      .from(drivers)
      .where(inCompany(drivers, ctx, eq(drivers.id, id)));
    if (!driver) throw notFound();
    return driver;
  }

  async create(ctx: CallerContext, dto: CreateDriverDto): Promise<DriverView> {
    const email = dto.email.toLowerCase();
    const language = dto.preferred_language ?? 'en';
    const passwordHash = dto.password ? await this.passwords.hash(dto.password) : undefined;
    try {
      const driver = await this.db.transaction(async (tx) => {
        let userId: string | null = null;
        if (passwordHash) {
          const [user] = await tx
            .insert(users)
            .values({ companyId: ctx.companyId, email, passwordHash, role: 'driver', preferredLanguage: language })
            .returning({ id: users.id });
          userId = user.id;
        }
        const [row] = await tx
          .insert(drivers)
          .values({
            companyId: ctx.companyId,
            userId,
            fullName: dto.full_name,
            fullNameBn: dto.full_name_bn ?? null,
            email,
            phone: dto.phone,
            licenceNumber: dto.licence_number,
            licenceExpiresOn: dto.licence_expires_on,
            preferredLanguage: language,
          })
          .returning();
        return row;
      });
      return toDriverView(driver);
    } catch (error) {
      throw duplicateError(error);
    }
  }

  async update(ctx: CallerContext, id: string, dto: UpdateDriverDto): Promise<DriverView> {
    const existing = await this.find(this.db, ctx, id);
    try {
      const driver = await this.db.transaction(async (tx) => {
        const [row] = await tx
          .update(drivers)
          .set({
            fullName: dto.full_name,
            fullNameBn: dto.full_name_bn,
            email: dto.email?.toLowerCase(),
            phone: dto.phone,
            licenceNumber: dto.licence_number,
            licenceExpiresOn: dto.licence_expires_on,
            preferredLanguage: dto.preferred_language,
          })
          .where(inCompany(drivers, ctx, eq(drivers.id, id)))
          .returning();
        if (existing.userId && (dto.email || dto.preferred_language)) {
          await tx
            .update(users)
            .set({ email: dto.email?.toLowerCase(), preferredLanguage: dto.preferred_language })
            .where(and(eq(users.id, existing.userId), eq(users.companyId, ctx.companyId)));
        }
        return row;
      });
      return toDriverView(driver);
    } catch (error) {
      throw duplicateError(error);
    }
  }
}
