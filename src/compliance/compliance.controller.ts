import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Caller, Roles } from '../auth/auth.decorators';
import { CallerContext } from '../common/caller-context';
import { ApiDoc } from '../openapi/api-doc.decorator';
import { EXAMPLE_IDS, pageExample } from '../openapi/examples';
import { ExpiringQuery } from './compliance.dto';
import { ComplianceService } from './compliance.service';

@ApiTags('Compliance')
@ApiBearerAuth()
@Controller('api/v1/compliance')
export class ComplianceController {
  constructor(private readonly compliance: ComplianceService) {}

  @Get('expiring')
  @Roles('fleet_manager')
  @ApiDoc({
    summary: 'Documents that are expired or expire within within_days (Dhaka dates)',
    success: {
      status: 200,
      example: pageExample({
        type: 'insurance',
        driver_id: null,
        truck_id: EXAMPLE_IDS.truck,
        label: 'DHAKA-METRO-TA-11-2345',
        expires_on: '2026-12-20',
        status: 'expiring',
        days_left: 7,
      }),
    },
    errors: [{ status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'within_days', code: 'OUT_OF_RANGE' }] }],
  })
  expiring(@Caller() caller: CallerContext, @Query() query: ExpiringQuery) {
    return this.compliance.listExpiring(caller, query);
  }
}
