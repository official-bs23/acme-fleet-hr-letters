import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Caller, Roles } from '../auth/auth.decorators';
import { CallerContext } from '../common/caller-context';
import { ParseIdPipe } from '../common/validators';
import { ApiDoc } from '../openapi/api-doc.decorator';
import { pageExample, TRUCK_EXAMPLE } from '../openapi/examples';
import { CreateTruckDto, ListTrucksQuery, UpdateTruckDto } from './trucks.dto';
import { TrucksService } from './trucks.service';

@ApiTags('Trucks')
@ApiBearerAuth()
@Controller('api/v1/trucks')
@Roles('fleet_manager')
export class TrucksController {
  constructor(private readonly trucks: TrucksService) {}

  @Get()
  @ApiDoc({
    summary: 'List trucks (paged, searchable by registration number)',
    success: { status: 200, example: pageExample(TRUCK_EXAMPLE) },
    errors: [{ status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'per_page', code: 'OUT_OF_RANGE' }] }],
  })
  list(@Caller() caller: CallerContext, @Query() query: ListTrucksQuery) {
    return this.trucks.list(caller, query);
  }

  @Post()
  @ApiDoc({
    summary: 'Add a truck with its registration and insurance expiry dates',
    request: {
      type: CreateTruckDto,
      example: {
        registration_number: 'DHAKA-METRO-TA-11-2345',
        registration_expires_on: '2027-03-31',
        insurance_expires_on: '2027-01-15',
      },
    },
    success: { status: 201, example: TRUCK_EXAMPLE },
    errors: [
      { status: 409, code: 'DUPLICATE', fields: [{ field: 'registration_number', code: 'ALREADY_EXISTS' }] },
      { status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'insurance_expires_on', code: 'REQUIRED' }] },
    ],
  })
  create(@Caller() caller: CallerContext, @Body() body: CreateTruckDto) {
    return this.trucks.create(caller, body);
  }

  @Get(':id')
  @ApiDoc({
    summary: 'Get one truck',
    success: { status: 200, example: TRUCK_EXAMPLE },
    errors: [{ status: 404, code: 'NOT_FOUND' }],
  })
  get(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.trucks.get(caller, id);
  }

  @Patch(':id')
  @ApiDoc({
    summary: 'Change a truck (for example renewed insurance)',
    request: { type: UpdateTruckDto, example: { insurance_expires_on: '2028-01-15' } },
    success: { status: 200, example: TRUCK_EXAMPLE },
    errors: [
      { status: 404, code: 'NOT_FOUND' },
      { status: 409, code: 'DUPLICATE', fields: [{ field: 'registration_number', code: 'ALREADY_EXISTS' }] },
      { status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'status', code: 'NOT_ALLOWED' }] },
    ],
  })
  update(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string, @Body() body: UpdateTruckDto) {
    return this.trucks.update(caller, id, body);
  }
}
