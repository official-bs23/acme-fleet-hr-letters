import { Inject, Injectable } from '@nestjs/common';
import { AssignmentsService } from '../assignments/assignments.service';
import { CallerContext } from '../common/caller-context';
import { Clock } from '../common/clock';
import { notFound } from '../common/errors';
import { documentStatus } from '../compliance/compliance.rules';
import { DATABASE, Database } from '../database/database';
import { DriversService } from '../drivers/drivers.service';
import { LettersService } from '../letters/letters.service';
import { toTripView, TripsService } from '../trips/trips.service';
import { TrucksService } from '../trucks/trucks.service';

/** Builds the driver's screens so that each screen needs exactly one call. */
@Injectable()
export class MobileService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly clock: Clock,
    private readonly driversService: DriversService,
    private readonly trucksService: TrucksService,
    private readonly assignmentsService: AssignmentsService,
    private readonly tripsService: TripsService,
    private readonly lettersService: LettersService,
  ) {}

  async home(ctx: CallerContext) {
    if (!ctx.driverId) throw notFound();
    const today = this.clock.todayInDhaka();
    const driver = await this.driversService.find(this.db, ctx, ctx.driverId);
    const [assignment, trip, unread] = await Promise.all([
      this.assignmentsService.activeForDriverOn(this.db, ctx.companyId, driver.id, today),
      this.tripsService.inProgressFor(ctx, driver.id),
      this.lettersService.unreadCount(ctx, driver.id),
    ]);
    const truck = assignment ? await this.trucksService.find(this.db, ctx, assignment.truckId) : undefined;
    return {
      today,
      profile: {
        id: driver.id,
        full_name: driver.fullName,
        full_name_bn: driver.fullNameBn,
        licence_number: driver.licenceNumber,
        preferred_language: driver.preferredLanguage,
      },
      documents: { licence: documentStatus(driver.licenceExpiresOn, today) },
      assignment:
        assignment && truck
          ? {
              id: assignment.id,
              starts_on: assignment.startsOn,
              ends_on: assignment.endsOn,
              truck: {
                id: truck.id,
                registration_number: truck.registrationNumber,
                documents: {
                  registration: documentStatus(truck.registrationExpiresOn, today),
                  insurance: documentStatus(truck.insuranceExpiresOn, today),
                },
              },
            }
          : null,
      current_trip: trip ? toTripView(trip) : null,
      unread_letters: unread,
    };
  }
}
