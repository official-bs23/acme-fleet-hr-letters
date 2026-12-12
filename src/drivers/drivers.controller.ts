import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Caller, Roles } from '../auth/auth.decorators';
import { CallerContext } from '../common/caller-context';
import { ParseIdPipe } from '../common/validators';
import { ApiDoc } from '../openapi/api-doc.decorator';
import { DRIVER_EXAMPLE, pageExample } from '../openapi/examples';
import { CreateDriverDto, ListDriversQuery, UpdateDriverDto } from './drivers.dto';
import { DriversService } from './drivers.service';

const CREATE_EXAMPLE = {
  full_name: 'Abdul Karim',
  full_name_bn: 'আবদুল করিম',
  email: 'abdul.karim@dhaka-movers.example',
  phone: '+8801711000001',
  licence_number: 'DK-0123456789',
  licence_expires_on: '2027-06-30',
  preferred_language: 'bn',
  password: 'a-long-pass-phrase',
};

@ApiTags('Drivers')
@ApiBearerAuth()
@Controller('api/v1/drivers')
export class DriversController {
  constructor(private readonly drivers: DriversService) {}

  @Get()
  @Roles('fleet_manager', 'hr_officer')
  @ApiDoc({
    summary: 'List drivers (paged; search English or Bangla names with q)',
    success: { status: 200, example: pageExample(DRIVER_EXAMPLE) },
    errors: [{ status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'sort', code: 'NOT_ALLOWED' }] }],
  })
  list(@Caller() caller: CallerContext, @Query() query: ListDriversQuery) {
    return this.drivers.list(caller, query);
  }

  @Post()
  @Roles('fleet_manager')
  @ApiDoc({
    summary: 'Add a driver, optionally with a mobile app sign-in',
    request: { type: CreateDriverDto, example: CREATE_EXAMPLE },
    success: { status: 201, example: DRIVER_EXAMPLE },
    errors: [
      { status: 409, code: 'DUPLICATE', fields: [{ field: 'licence_number', code: 'ALREADY_EXISTS' }] },
      { status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'full_name', code: 'REQUIRED' }] },
    ],
  })
  create(@Caller() caller: CallerContext, @Body() body: CreateDriverDto) {
    return this.drivers.create(caller, body);
  }

  @Get(':id')
  @Roles('fleet_manager', 'hr_officer')
  @ApiDoc({
    summary: 'Get one driver',
    success: { status: 200, example: DRIVER_EXAMPLE },
    errors: [{ status: 404, code: 'NOT_FOUND' }],
  })
  get(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.drivers.get(caller, id);
  }

  @Patch(':id')
  @Roles('fleet_manager')
  @ApiDoc({
    summary: 'Change a driver (for example a renewed licence)',
    request: { type: UpdateDriverDto, example: { licence_expires_on: '2028-06-30' } },
    success: { status: 200, example: DRIVER_EXAMPLE },
    errors: [
      { status: 404, code: 'NOT_FOUND' },
      { status: 409, code: 'DUPLICATE', fields: [{ field: 'email', code: 'ALREADY_EXISTS' }] },
      { status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'licence_expires_on', code: 'INVALID' }] },
    ],
  })
  update(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string, @Body() body: UpdateDriverDto) {
    return this.drivers.update(caller, id, body);
  }
}
