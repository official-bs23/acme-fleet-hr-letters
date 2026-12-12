import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Caller, Roles } from '../auth/auth.decorators';
import { CallerContext } from '../common/caller-context';
import { ParseIdPipe } from '../common/validators';
import { ApiDoc, ErrorExample } from '../openapi/api-doc.decorator';
import { EXAMPLE_IDS, LETTER_EXAMPLE, pageExample, RULE_EXAMPLE } from '../openapi/examples';
import { CreateLetterRuleDto, ListRulesQuery, UpdateLetterRuleDto } from './letter-rules.dto';
import { LetterRulesService } from './letter-rules.service';

const {
  id: _id,
  is_active: _active,
  version: _version,
  created_at: _c,
  updated_at: _u,
  ...CREATE_EXAMPLE
} = RULE_EXAMPLE;

const RULE_422: ErrorExample = {
  status: 422,
  code: 'VALIDATION_FAILED',
  fields: [
    { field: 'conditions.all[0].fact', code: 'NOT_ALLOWED', meta: { trigger: 'driver_licence_expiry' } },
    { field: 'cooldown_working_days', code: 'OUT_OF_RANGE' },
  ],
};

const EVALUATION_EXAMPLE = {
  rule_id: EXAMPLE_IDS.rule,
  mode: 'dry_run',
  run_date: '2026-12-13',
  totals: { evaluated: 2, would_send: 1, sent: 0, skipped_cooldown: 1, not_matched: 0 },
  items: [
    {
      driver_id: EXAMPLE_IDS.driver,
      driver_name: 'Abdul Karim',
      subject_key: `licence:${EXAMPLE_IDS.driver}`,
      decision: 'would_send',
      reason: 'Matched: licence DK-0123456789 expires on 2026-12-23 (in 10 days).',
      facts: { days_until_expiry: 10, is_expired: false, driver_language: 'bn' },
      language: 'bn',
      preview: { subject: LETTER_EXAMPLE.subject, body: LETTER_EXAMPLE.body },
    },
    {
      driver_id: '01938f2e-0000-7000-8000-000000000012',
      driver_name: 'Rahim Uddin',
      subject_key: 'licence:01938f2e-0000-7000-8000-000000000012',
      decision: 'skipped_cooldown',
      reason:
        'Matched (licence DK-0987654321 expires on 2026-12-20 (in 7 days)), but the same letter was sent recently; the cool-down ends on 2026-12-15.',
      facts: { days_until_expiry: 7, is_expired: false, driver_language: 'en' },
      language: 'en',
      cooldown_ends_on: '2026-12-15',
    },
  ],
};

@ApiTags('Letter rules')
@ApiBearerAuth()
@Controller('api/v1/letter-rules')
@Roles('hr_officer')
export class LetterRulesController {
  constructor(private readonly rules: LetterRulesService) {}

  @Get()
  @ApiDoc({
    summary: 'List letter rules (paged)',
    success: { status: 200, example: pageExample(RULE_EXAMPLE) },
    errors: [{ status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'trigger', code: 'NOT_ALLOWED' }] }],
  })
  list(@Caller() caller: CallerContext, @Query() query: ListRulesQuery) {
    return this.rules.list(caller, query);
  }

  @Post()
  @ApiDoc({
    summary: 'Add a rule (saved inactive)',
    request: { type: CreateLetterRuleDto, example: CREATE_EXAMPLE },
    success: { status: 201, example: RULE_EXAMPLE },
    errors: [RULE_422],
  })
  create(@Caller() caller: CallerContext, @Body() body: CreateLetterRuleDto) {
    return this.rules.create(caller, body);
  }

  @Post('dry-run')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Dry-run an unsaved rule: who would get which letter and why (nothing is saved or sent)',
    request: { type: CreateLetterRuleDto, example: CREATE_EXAMPLE },
    success: { status: 200, example: { ...EVALUATION_EXAMPLE, rule_id: null } },
    errors: [RULE_422],
  })
  dryRunUnsaved(@Caller() caller: CallerContext, @Body() body: CreateLetterRuleDto) {
    return this.rules.dryRunUnsaved(caller, body);
  }

  @Get(':id')
  @ApiDoc({
    summary: 'Get one rule',
    success: { status: 200, example: RULE_EXAMPLE },
    errors: [{ status: 404, code: 'NOT_FOUND' }],
  })
  get(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.rules.get(caller, id);
  }

  @Patch(':id')
  @ApiDoc({
    summary: 'Change a rule (used from the next run)',
    request: {
      type: UpdateLetterRuleDto,
      example: { conditions: { all: [{ fact: 'days_until_expiry', op: 'lte', value: 14 }] } },
    },
    success: { status: 200, example: { ...RULE_EXAMPLE, version: 2 } },
    errors: [{ status: 404, code: 'NOT_FOUND' }, { status: 409, code: 'RULE_CONFLICT' }, RULE_422],
  })
  update(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string, @Body() body: UpdateLetterRuleDto) {
    return this.rules.update(caller, id, body);
  }

  @Post(':id/activate')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Activate a rule (refused if another active rule has the same letter type and trigger)',
    success: { status: 200, example: { ...RULE_EXAMPLE, is_active: true } },
    errors: [
      { status: 404, code: 'NOT_FOUND' },
      {
        status: 409,
        code: 'RULE_CONFLICT',
        fields: [
          {
            field: 'trigger',
            code: 'ACTIVE_RULE_EXISTS',
            meta: { rule_id: EXAMPLE_IDS.rule, rule_name: 'Licence expires within 30 days' },
          },
        ],
      },
    ],
  })
  activate(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.rules.activate(caller, id);
  }

  @Post(':id/deactivate')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Deactivate a rule',
    success: { status: 200, example: RULE_EXAMPLE },
    errors: [{ status: 404, code: 'NOT_FOUND' }],
  })
  deactivate(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.rules.deactivate(caller, id);
  }

  @Post(':id/dry-run')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Dry-run a saved rule: who would get which letter and why (nothing is saved or sent)',
    success: { status: 200, example: EVALUATION_EXAMPLE },
    errors: [{ status: 404, code: 'NOT_FOUND' }],
  })
  dryRun(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.rules.dryRun(caller, id);
  }

  @Post(':id/run')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Run an active rule now (each letter once per cool-down)',
    success: {
      status: 200,
      example: {
        ...EVALUATION_EXAMPLE,
        mode: 'run',
        totals: { evaluated: 2, would_send: 0, sent: 1, skipped_cooldown: 1, not_matched: 0 },
      },
    },
    errors: [
      { status: 404, code: 'NOT_FOUND' },
      { status: 409, code: 'RULE_NOT_ACTIVE' },
    ],
  })
  run(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.rules.run(caller, id);
  }
}
