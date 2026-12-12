import { Module } from '@nestjs/common';
import { AssignmentsModule } from '../assignments/assignments.module';
import { DriversModule } from '../drivers/drivers.module';
import { IdempotencyModule } from '../idempotency/idempotency.module';
import { LettersModule } from '../letters/letters.module';
import { TripsModule } from '../trips/trips.module';
import { TrucksModule } from '../trucks/trucks.module';
import { MobileController } from './mobile.controller';
import { MobileService } from './mobile.service';

@Module({
  imports: [DriversModule, TrucksModule, AssignmentsModule, TripsModule, LettersModule, IdempotencyModule],
  controllers: [MobileController],
  providers: [MobileService],
})
export class MobileModule {}
