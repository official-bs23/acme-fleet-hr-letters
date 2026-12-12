import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, gte, lte } from 'drizzle-orm';
import { CallerContext } from '../common/caller-context';
import { Clock } from '../common/clock';
import { addDays, IsoDate } from '../common/dates';
import { AppError } from '../common/errors';
import { Page, toPage } from '../common/pagination';
import { inCompany } from '../common/tenancy';
import { DATABASE, Database } from '../database/database';
import { complianceBlocks, drivers, trucks } from '../database/schema';
import { DriverRow } from '../drivers/drivers.service';
import { TruckRow } from '../trucks/trucks.service';
import { DocumentType, documentStatus, evaluateDocuments, toFieldErrors } from './compliance.rules';
import { ExpiringQuery } from './compliance.dto';

export type BlockedAction = 'assignment' | 'trip_start';

export interface ExpiringDocument {
  type: DocumentType;
  driver_id: string | null;
  truck_id: string | null;
  label: string;
  expires_on: IsoDate;
  status: 'expired' | 'expiring';
  days_left: number;
}

@Injectable()
export class ComplianceService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly clock: Clock,
  ) {}

  /**
   * Refuses the action when any document is expired on `onDate` (or before `untilDate`).
   * The refusal is recorded as a compliance block, and nothing else is written.
   * Call it outside any open transaction so the block is kept when the action is refused.
   */
  async assertCompliant(
    ctx: Pick<CallerContext, 'companyId'>,
    driver: DriverRow,
    truck: TruckRow,
    action: BlockedAction,
    onDate: IsoDate,
    untilDate?: IsoDate,
  ): Promise<void> {
    const expired = evaluateDocuments(
      {
        licence: driver.licenceExpiresOn,
        registration: truck.registrationExpiresOn,
        insurance: truck.insuranceExpiresOn,
      },
      onDate,
      untilDate,
    );
    if (expired.length === 0) return;
    await this.db.insert(complianceBlocks).values({
      companyId: ctx.companyId,
      driverId: driver.id,
      truckId: truck.id,
      action,
      reasons: expired.map((doc) => ({ type: doc.type, expires_on: doc.expiresOn, reason: doc.reason })),
      occurredAt: this.clock.now(),
    });
    throw new AppError(409, 'DOCUMENT_EXPIRED', toFieldErrors(expired));
  }

  /** Expired documents and documents expiring within `within_days`, soonest first. */
  async listExpiring(ctx: CallerContext, query: ExpiringQuery): Promise<Page<ExpiringDocument>> {
    const today = this.clock.todayInDhaka();
    const limit = addDays(today, query.within_days);
    const [driverRows, truckRows] = await Promise.all([
      this.db
        .select()
        .from(drivers)
        .where(inCompany(drivers, ctx, lte(drivers.licenceExpiresOn, limit))),
      this.db
        .select()
        .from(trucks)
        .where(inCompany(trucks, ctx, eq(trucks.status, 'active'))),
    ]);
    const items: ExpiringDocument[] = [
      ...driverRows.map((driver) =>
        this.item('licence', driver.id, null, driver.licenceNumber, driver.licenceExpiresOn, today),
      ),
      ...truckRows.flatMap((truck) => [
        this.item('registration', null, truck.id, truck.registrationNumber, truck.registrationExpiresOn, today),
        this.item('insurance', null, truck.id, truck.registrationNumber, truck.insuranceExpiresOn, today),
      ]),
    ]
      .filter((item) => item.expires_on <= limit)
      .sort((a, b) => a.expires_on.localeCompare(b.expires_on) || a.label.localeCompare(b.label));
    const start = (query.page - 1) * query.per_page;
    return toPage(items.slice(start, start + query.per_page), items.length, query);
  }

  /** Blocked attempts of one driver since an instant; used by the repeated-blocks letter rule. */
  async countBlocksSince(companyId: string, driverId: string, since: Date): Promise<number> {
    const [{ total }] = await this.db
      .select({ total: count() })
      .from(complianceBlocks)
      .where(
        and(
          eq(complianceBlocks.companyId, companyId),
          eq(complianceBlocks.driverId, driverId),
          gte(complianceBlocks.occurredAt, since),
        ),
      );
    return total;
  }

  private item(
    type: DocumentType,
    driverId: string | null,
    truckId: string | null,
    label: string,
    expiresOn: IsoDate,
    today: IsoDate,
  ): ExpiringDocument {
    const { status, days_left } = documentStatus(expiresOn, today, Number.MAX_SAFE_INTEGER);
    return {
      type,
      driver_id: driverId,
      truck_id: truckId,
      label,
      expires_on: expiresOn,
      status: status === 'expired' ? 'expired' : 'expiring',
      days_left,
    };
  }
}
