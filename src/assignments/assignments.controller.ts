import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Caller, Roles } from '../auth/auth.decorators';
import { CallerContext } from '../common/caller-context';
import { ParseIdPipe } from '../common/validators';
import { ApiDoc } from '../openapi/api-doc.decorator';
import { ASSIGNMENT_EXAMPLE, EXAMPLE_IDS, pageExample } from '../openapi/examples';
import { CreateAssignmentDto, ListAssignmentsQuery } from './assignments.dto';
import { AssignmentsService } from './assignments.service';

@ApiTags('Assignments')
@ApiBearerAuth()
@Controller('api/v1/assignments')
@Roles('fleet_manager')
export class AssignmentsController {
  constructor(private readonly assignments: AssignmentsService) {}

  @Get()
  @ApiDoc({
    summary: 'List assignments (paged)',
    success: { status: 200, example: pageExample(ASSIGNMENT_EXAMPLE) },
    errors: [{ status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'status', code: 'NOT_ALLOWED' }] }],
  })
  list(@Caller() caller: CallerContext, @Query() query: ListAssignmentsQuery) {
    return this.assignments.list(caller, query);
  }

  @Post()
  @ApiDoc({
    summary: 'Assign a driver to a truck for a date range (refused if a document is or will be expired)',
    request: {
      type: CreateAssignmentDto,
      example: {
        driver_id: EXAMPLE_IDS.driver,
        truck_id: EXAMPLE_IDS.truck,
        starts_on: '2026-12-13',
        ends_on: '2026-12-17',
      },
    },
    success: { status: 201, example: ASSIGNMENT_EXAMPLE },
    errors: [
      { status: 404, code: 'NOT_FOUND' },
      {
        status: 409,
        code: 'DOCUMENT_EXPIRED',
        fields: [{ field: 'licence', code: 'EXPIRED', meta: { expires_on: '2026-12-12' } }],
      },
      { status: 409, code: 'ASSIGNMENT_OVERLAP' },
      { status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'ends_on', code: 'END_BEFORE_START' }] },
    ],
  })
  create(@Caller() caller: CallerContext, @Body() body: CreateAssignmentDto) {
    return this.assignments.create(caller, body);
  }

  @Get(':id')
  @ApiDoc({
    summary: 'Get one assignment',
    success: { status: 200, example: ASSIGNMENT_EXAMPLE },
    errors: [{ status: 404, code: 'NOT_FOUND' }],
  })
  get(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.assignments.get(caller, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Cancel an active assignment',
    success: { status: 200, example: { ...ASSIGNMENT_EXAMPLE, status: 'cancelled' } },
    errors: [
      { status: 404, code: 'NOT_FOUND' },
      { status: 409, code: 'ASSIGNMENT_NOT_ACTIVE' },
    ],
  })
  cancel(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.assignments.cancel(caller, id);
  }
}
