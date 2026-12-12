import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Caller, Roles } from '../auth/auth.decorators';
import { CallerContext } from '../common/caller-context';
import { ParseIdPipe } from '../common/validators';
import { ApiDoc } from '../openapi/api-doc.decorator';
import { pageExample, TRIP_EXAMPLE } from '../openapi/examples';
import { ListTripsQuery } from './trips.dto';
import { TripsService } from './trips.service';

@ApiTags('Trips')
@ApiBearerAuth()
@Controller('api/v1/trips')
@Roles('fleet_manager', 'hr_officer')
export class TripsController {
  constructor(private readonly trips: TripsService) {}

  @Get()
  @ApiDoc({
    summary: 'List trips (paged, newest first)',
    success: { status: 200, example: pageExample(TRIP_EXAMPLE) },
    errors: [{ status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'driver_id', code: 'INVALID' }] }],
  })
  list(@Caller() caller: CallerContext, @Query() query: ListTripsQuery) {
    return this.trips.list(caller, query);
  }

  @Get(':id')
  @ApiDoc({
    summary: 'Get one trip',
    success: { status: 200, example: TRIP_EXAMPLE },
    errors: [{ status: 404, code: 'NOT_FOUND' }],
  })
  get(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.trips.get(caller, id);
  }
}
