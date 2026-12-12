import { Inject, Injectable } from '@nestjs/common';
import { count, eq, ilike } from 'drizzle-orm';
import { CallerContext } from '../common/caller-context';
import { conflict, isUniqueViolation, notFound } from '../common/errors';
import { orderBy, Page, pageWindow, searchPattern, toPage } from '../common/pagination';
import { inCompany } from '../common/tenancy';
import { DATABASE, Database, Executor } from '../database/database';
import { trucks } from '../database/schema';
import { CreateTruckDto, ListTrucksQuery, UpdateTruckDto } from './trucks.dto';

export type TruckRow = typeof trucks.$inferSelect;

export function toTruckView(truck: TruckRow) {
  return {
    id: truck.id,
    registration_number: truck.registrationNumber,
    registration_expires_on: truck.registrationExpiresOn,
    insurance_expires_on: truck.insuranceExpiresOn,
    status: truck.status,
    created_at: truck.createdAt,
    updated_at: truck.updatedAt,
  };
}

export type TruckView = ReturnType<typeof toTruckView>;

const SORTABLE = {
  created_at: trucks.createdAt,
  registration_number: trucks.registrationNumber,
  registration_expires_on: trucks.registrationExpiresOn,
  insurance_expires_on: trucks.insuranceExpiresOn,
};

function duplicateError(error: unknown): Error {
  if (isUniqueViolation(error, 'uq_trucks_company_registration')) {
    return conflict('DUPLICATE', [{ field: 'registration_number', code: 'ALREADY_EXISTS' }]);
  }
  return error as Error;
}

@Injectable()
export class TrucksService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list(ctx: CallerContext, query: ListTrucksQuery): Promise<Page<TruckView>> {
    const where = inCompany(
      trucks,
      ctx,
      query.q ? ilike(trucks.registrationNumber, searchPattern(query.q)) : undefined,
      query.status ? eq(trucks.status, query.status) : undefined,
    );
    const { limit, offset } = pageWindow(query);
    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(trucks)
        .where(where)
        .orderBy(orderBy(query.sort, SORTABLE, '-created_at'), trucks.id)
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(trucks).where(where),
    ]);
    return toPage(rows.map(toTruckView), total, query);
  }

  async get(ctx: CallerContext, id: string): Promise<TruckView> {
    return toTruckView(await this.find(this.db, ctx, id));
  }

  async find(executor: Executor, ctx: Pick<CallerContext, 'companyId'>, id: string): Promise<TruckRow> {
    const [truck] = await executor
      .select()
      .from(trucks)
      .where(inCompany(trucks, ctx, eq(trucks.id, id)));
    if (!truck) throw notFound();
    return truck;
  }

  async create(ctx: CallerContext, dto: CreateTruckDto): Promise<TruckView> {
    try {
      const [truck] = await this.db
        .insert(trucks)
        .values({
          companyId: ctx.companyId,
          registrationNumber: dto.registration_number,
          registrationExpiresOn: dto.registration_expires_on,
          insuranceExpiresOn: dto.insurance_expires_on,
          status: dto.status ?? 'active',
        })
        .returning();
      return toTruckView(truck);
    } catch (error) {
      throw duplicateError(error);
    }
  }

  async update(ctx: CallerContext, id: string, dto: UpdateTruckDto): Promise<TruckView> {
    await this.find(this.db, ctx, id);
    try {
      const [truck] = await this.db
        .update(trucks)
        .set({
          registrationNumber: dto.registration_number,
          registrationExpiresOn: dto.registration_expires_on,
          insuranceExpiresOn: dto.insurance_expires_on,
          status: dto.status,
        })
        .where(inCompany(trucks, ctx, eq(trucks.id, id)))
        .returning();
      return toTruckView(truck);
    } catch (error) {
      throw duplicateError(error);
    }
  }
}
