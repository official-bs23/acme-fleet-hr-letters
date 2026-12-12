import { Module } from '@nestjs/common';
import { AssignmentsModule } from '../assignments/assignments.module';
import { ComplianceModule } from '../compliance/compliance.module';
import { DriversModule } from '../drivers/drivers.module';
import { TrucksModule } from '../trucks/trucks.module';
import { TripsController } from './trips.controller';
import { TripsService } from './trips.service';

@Module({
  imports: [AssignmentsModule, DriversModule, TrucksModule, ComplianceModule],
  controllers: [TripsController],
  providers: [TripsService],
  exports: [TripsService],
})
export class TripsModule {}
