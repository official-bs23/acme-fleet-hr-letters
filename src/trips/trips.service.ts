import { Inject, Injectable } from '@nestjs/common';
import { count, eq } from 'drizzle-orm';
import { AssignmentsService } from '../assignments/assignments.service';
import { CallerContext } from '../common/caller-context';
import { Clock } from '../common/clock';
import { AppError, conflict, isUniqueViolation, notFound } from '../common/errors';
import { orderBy, Page, pageWindow, toPage } from '../common/pagination';
import { inCompany } from '../common/tenancy';
import { ComplianceService } from '../compliance/compliance.service';
import { DATABASE, Database, Transaction } from '../database/database';
import { trips } from '../database/schema';
import { DriversService } from '../drivers/drivers.service';
import { TrucksService } from '../trucks/trucks.service';
import { ListTripsQuery, MyTripsQuery, StartTripDto } from './trips.dto';

export type TripRow = typeof trips.$inferSelect;

export function toTripView(row: TripRow) {
  return {
    id: row.id,
    assignment_id: row.assignmentId,
    driver_id: row.driverId,
    truck_id: row.truckId,
    origin: row.origin,
    destination: row.destination,
    status: row.status,
    started_at: row.startedAt,
    completed_at: row.completedAt,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export type TripView = ReturnType<typeof toTripView>;

export interface TripStartPlan {
  assignmentId: string;
  driverId: string;
  truckId: string;
}

const SORTABLE = { started_at: trips.startedAt, created_at: trips.createdAt };

function ownDriverId(ctx: CallerContext): string {
  if (!ctx.driverId) throw notFound();
  return ctx.driverId;
}

@Injectable()
export class TripsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly clock: Clock,
    private readonly assignmentsService: AssignmentsService,
    private readonly driversService: DriversService,
    private readonly trucksService: TrucksService,
    private readonly compliance: ComplianceService,
  ) {}

  /** Staff view: every trip of the company. */
  list(ctx: CallerContext, query: ListTripsQuery): Promise<Page<TripView>> {
    return this.page(ctx, query, query.driver_id, query.truck_id);
  }

  /** Driver view: only the caller's own trips, newest first. */
  listMine(ctx: CallerContext, query: MyTripsQuery): Promise<Page<TripView>> {
    return this.page(ctx, query, ownDriverId(ctx));
  }

  async get(ctx: CallerContext, id: string): Promise<TripView> {
    const [row] = await this.db
      .select()
      .from(trips)
      .where(inCompany(trips, ctx, eq(trips.id, id)));
    if (!row) throw notFound();
    return toTripView(row);
  }

  /** A driver may only see their own trip; anyone else's answers 404. */
  async getMine(ctx: CallerContext, id: string): Promise<TripView> {
    const [row] = await this.db
      .select()
      .from(trips)
      .where(inCompany(trips, ctx, eq(trips.id, id), eq(trips.driverId, ownDriverId(ctx))));
    if (!row) throw notFound();
    return toTripView(row);
  }

  async inProgressFor(ctx: CallerContext, driverId: string): Promise<TripRow | undefined> {
    const [row] = await this.db
      .select()
      .from(trips)
      .where(inCompany(trips, ctx, eq(trips.driverId, driverId), eq(trips.status, 'in_progress')));
    return row;
  }

  /**
   * Checks everything a trip start needs before anything is written: an active assignment covering
   * today (Dhaka) and valid documents. A document refusal is recorded as a compliance block.
   */
  async planStart(ctx: CallerContext): Promise<TripStartPlan> {
    const driverId = ownDriverId(ctx);
    const today = this.clock.todayInDhaka();
    const assignment = await this.assignmentsService.activeForDriverOn(this.db, ctx.companyId, driverId, today);
    if (!assignment) throw new AppError(409, 'NO_ACTIVE_ASSIGNMENT');
    const driver = await this.driversService.find(this.db, ctx, driverId);
    const truck = await this.trucksService.find(this.db, ctx, assignment.truckId);
    await this.compliance.assertCompliant(ctx, driver, truck, 'trip_start', today);
    return { assignmentId: assignment.id, driverId, truckId: truck.id };
  }

  /** Writes the trip inside the caller's transaction; one trip in progress per driver and per truck. */
  async start(tx: Transaction, ctx: CallerContext, plan: TripStartPlan, dto: StartTripDto): Promise<TripView> {
    try {
      const [row] = await tx
        .insert(trips)
        .values({
          companyId: ctx.companyId,
          assignmentId: plan.assignmentId,
          driverId: plan.driverId,
          truckId: plan.truckId,
          origin: dto.origin,
          destination: dto.destination,
          startedAt: this.clock.now(),
        })
        .returning();
      return toTripView(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('TRIP_ALREADY_IN_PROGRESS');
      throw error;
    }
  }

  async complete(tx: Transaction, ctx: CallerContext, id: string): Promise<TripView> {
    const driverId = ownDriverId(ctx);
    const [existing] = await tx
      .select()
      .from(trips)
      .where(inCompany(trips, ctx, eq(trips.id, id), eq(trips.driverId, driverId)))
      .for('update');
    if (!existing) throw notFound();
    if (existing.status !== 'in_progress') throw conflict('TRIP_NOT_IN_PROGRESS');
    const [row] = await tx
      .update(trips)
      .set({ status: 'completed', completedAt: this.clock.now() })
      .where(eq(trips.id, id))
      .returning();
    return toTripView(row);
  }

  private async page(
    ctx: CallerContext,
    query: MyTripsQuery,
    driverId?: string,
    truckId?: string,
  ): Promise<Page<TripView>> {
    const where = inCompany(
      trips,
      ctx,
      driverId ? eq(trips.driverId, driverId) : undefined,
      truckId ? eq(trips.truckId, truckId) : undefined,
      query.status ? eq(trips.status, query.status) : undefined,
    );
    const { limit, offset } = pageWindow(query);
    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(trips)
        .where(where)
        .orderBy(orderBy(query.sort, SORTABLE, '-started_at'), trips.id)
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(trips).where(where),
    ]);
    return toPage(rows.map(toTripView), total, query);
  }
}
