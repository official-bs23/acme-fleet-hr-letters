import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, gte, lte, or } from 'drizzle-orm';
import { CallerContext } from '../common/caller-context';
import { Clock } from '../common/clock';
import { IsoDate } from '../common/dates';
import { AppError, conflict, notFound, validationError } from '../common/errors';
import { orderBy, Page, pageWindow, toPage } from '../common/pagination';
import { inCompany } from '../common/tenancy';
import { ComplianceService } from '../compliance/compliance.service';
import { DATABASE, Database, Executor } from '../database/database';
import { assignments, drivers, trucks } from '../database/schema';
import { DriversService } from '../drivers/drivers.service';
import { TrucksService } from '../trucks/trucks.service';
import { CreateAssignmentDto, ListAssignmentsQuery } from './assignments.dto';

export type AssignmentRow = typeof assignments.$inferSelect;

export function toAssignmentView(row: AssignmentRow) {
  return {
    id: row.id,
    driver_id: row.driverId,
    truck_id: row.truckId,
    starts_on: row.startsOn,
    ends_on: row.endsOn,
    status: row.status,
    assigned_by: row.assignedBy,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export type AssignmentView = ReturnType<typeof toAssignmentView>;

const SORTABLE = { created_at: assignments.createdAt, starts_on: assignments.startsOn, ends_on: assignments.endsOn };

@Injectable()
export class AssignmentsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly clock: Clock,
    private readonly driversService: DriversService,
    private readonly trucksService: TrucksService,
    private readonly compliance: ComplianceService,
  ) {}

  async list(ctx: CallerContext, query: ListAssignmentsQuery): Promise<Page<AssignmentView>> {
    const where = inCompany(
      assignments,
      ctx,
      query.driver_id ? eq(assignments.driverId, query.driver_id) : undefined,
      query.truck_id ? eq(assignments.truckId, query.truck_id) : undefined,
      query.status ? eq(assignments.status, query.status) : undefined,
    );
    const { limit, offset } = pageWindow(query);
    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(assignments)
        .where(where)
        .orderBy(orderBy(query.sort, SORTABLE, '-starts_on'), assignments.id)
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(assignments).where(where),
    ]);
    return toPage(rows.map(toAssignmentView), total, query);
  }

  async get(ctx: CallerContext, id: string): Promise<AssignmentView> {
    const [row] = await this.db
      .select()
      .from(assignments)
      .where(inCompany(assignments, ctx, eq(assignments.id, id)));
    if (!row) throw notFound();
    return toAssignmentView(row);
  }

  /**
   * Pairs a driver with a truck for a date range. Refused (409) when a document is expired today or
   * expires before the last day, or when either already has an overlapping active assignment.
   */
  async create(ctx: CallerContext, dto: CreateAssignmentDto): Promise<AssignmentView> {
    const today = this.clock.todayInDhaka();
    this.checkDates(dto, today);
    const driver = await this.driversService.find(this.db, ctx, dto.driver_id);
    const truck = await this.trucksService.find(this.db, ctx, dto.truck_id);
    if (truck.status !== 'active') throw validationError([{ field: 'truck_id', code: 'NOT_ALLOWED' }]);
    await this.compliance.assertCompliant(ctx, driver, truck, 'assignment', dto.starts_on, dto.ends_on);
    const row = await this.db.transaction(async (tx) => {
      // Lock the driver and truck rows so two overlapping requests cannot both pass the overlap check.
      await tx.select({ id: drivers.id }).from(drivers).where(eq(drivers.id, driver.id)).for('update');
      await tx.select({ id: trucks.id }).from(trucks).where(eq(trucks.id, truck.id)).for('update');
      if (await this.overlaps(tx, ctx, dto.driver_id, dto.truck_id, dto.starts_on, dto.ends_on)) {
        throw conflict('ASSIGNMENT_OVERLAP');
      }
      const [inserted] = await tx
        .insert(assignments)
        .values({
          companyId: ctx.companyId,
          driverId: driver.id,
          truckId: truck.id,
          startsOn: dto.starts_on,
          endsOn: dto.ends_on,
          assignedBy: ctx.userId,
        })
        .returning();
      return inserted;
    });
    return toAssignmentView(row);
  }

  async cancel(ctx: CallerContext, id: string): Promise<AssignmentView> {
    await this.get(ctx, id);
    const [row] = await this.db
      .update(assignments)
      .set({ status: 'cancelled' })
      .where(inCompany(assignments, ctx, eq(assignments.id, id), eq(assignments.status, 'active')))
      .returning();
    if (!row) throw new AppError(409, 'ASSIGNMENT_NOT_ACTIVE');
    return toAssignmentView(row);
  }

  /** The driver's active assignment that covers the given Dhaka date, if any. */
  async activeForDriverOn(executor: Executor, companyId: string, driverId: string, date: IsoDate) {
    const [row] = await executor
      .select()
      .from(assignments)
      .where(
        and(
          eq(assignments.companyId, companyId),
          eq(assignments.driverId, driverId),
          eq(assignments.status, 'active'),
          lte(assignments.startsOn, date),
          gte(assignments.endsOn, date),
        ),
      )
      .orderBy(assignments.startsOn)
      .limit(1);
    return row;
  }

  private checkDates(dto: CreateAssignmentDto, today: IsoDate): void {
    if (dto.ends_on < dto.starts_on) throw validationError([{ field: 'ends_on', code: 'END_BEFORE_START' }]);
    if (dto.starts_on < today)
      throw validationError([{ field: 'starts_on', code: 'OUT_OF_RANGE', meta: { min: today } }]);
  }

  private async overlaps(
    executor: Executor,
    ctx: CallerContext,
    driverId: string,
    truckId: string,
    startsOn: IsoDate,
    endsOn: IsoDate,
  ): Promise<boolean> {
    const [{ total }] = await executor
      .select({ total: count() })
      .from(assignments)
      .where(
        inCompany(
          assignments,
          ctx,
          eq(assignments.status, 'active'),
          or(eq(assignments.driverId, driverId), eq(assignments.truckId, truckId)),
          lte(assignments.startsOn, endsOn),
          gte(assignments.endsOn, startsOn),
        ),
      );
    return total > 0;
  }
}
