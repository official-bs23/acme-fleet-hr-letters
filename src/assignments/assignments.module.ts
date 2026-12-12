import { Module } from '@nestjs/common';
import { ComplianceModule } from '../compliance/compliance.module';
import { DriversModule } from '../drivers/drivers.module';
import { TrucksModule } from '../trucks/trucks.module';
import { AssignmentsController } from './assignments.controller';
import { AssignmentsService } from './assignments.service';

@Module({
  imports: [DriversModule, TrucksModule, ComplianceModule],
  controllers: [AssignmentsController],
  providers: [AssignmentsService],
  exports: [AssignmentsService],
})
export class AssignmentsModule {}
