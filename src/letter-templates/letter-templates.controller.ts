import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Caller, Roles } from '../auth/auth.decorators';
import { CallerContext } from '../common/caller-context';
import { ParseIdPipe } from '../common/validators';
import { ApiDoc } from '../openapi/api-doc.decorator';
import { pageExample, TEMPLATE_EXAMPLE } from '../openapi/examples';
import {
  CreateLetterTemplateDto,
  ListTemplatesQuery,
  PreviewTemplateDto,
  UpdateLetterTemplateDto,
} from './letter-templates.dto';
import { LetterTemplatesService } from './letter-templates.service';

const { id: _id, version: _version, created_at: _created, updated_at: _updated, ...CREATE_EXAMPLE } = TEMPLATE_EXAMPLE;

@ApiTags('Letter templates')
@ApiBearerAuth()
@Controller('api/v1/letter-templates')
@Roles('hr_officer')
export class LetterTemplatesController {
  constructor(private readonly templates: LetterTemplatesService) {}

  @Get()
  @ApiDoc({
    summary: 'List letter templates (paged)',
    success: { status: 200, example: pageExample(TEMPLATE_EXAMPLE) },
    errors: [{ status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'page', code: 'OUT_OF_RANGE' }] }],
  })
  list(@Caller() caller: CallerContext, @Query() query: ListTemplatesQuery) {
    return this.templates.list(caller, query);
  }

  @Post()
  @ApiDoc({
    summary: 'Add a template: plain text in English and Bangla, with whitelisted {{placeholders}}',
    request: { type: CreateLetterTemplateDto, example: CREATE_EXAMPLE },
    success: { status: 201, example: TEMPLATE_EXAMPLE },
    errors: [
      { status: 409, code: 'DUPLICATE', fields: [{ field: 'code', code: 'ALREADY_EXISTS' }] },
      {
        status: 422,
        code: 'VALIDATION_FAILED',
        fields: [{ field: 'body_en', code: 'UNKNOWN_PLACEHOLDER', meta: { placeholder: 'driver.salary' } }],
      },
    ],
  })
  create(@Caller() caller: CallerContext, @Body() body: CreateLetterTemplateDto) {
    return this.templates.create(caller, body);
  }

  @Get(':id')
  @ApiDoc({
    summary: 'Get one template',
    success: { status: 200, example: TEMPLATE_EXAMPLE },
    errors: [{ status: 404, code: 'NOT_FOUND' }],
  })
  get(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.templates.get(caller, id);
  }

  @Patch(':id')
  @ApiDoc({
    summary: 'Change a template (makes a new version; issued letters do not change)',
    request: {
      type: UpdateLetterTemplateDto,
      example: { subject_en: 'Reminder: licence expiry on {{document.expires_on}}' },
    },
    success: { status: 200, example: { ...TEMPLATE_EXAMPLE, version: 2 } },
    errors: [
      { status: 404, code: 'NOT_FOUND' },
      { status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'subject_bn', code: 'REQUIRED' }] },
    ],
  })
  update(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string, @Body() body: UpdateLetterTemplateDto) {
    return this.templates.update(caller, id, body);
  }

  @Post(':id/preview')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Preview a template in both languages with sample values (nothing is saved)',
    request: { type: PreviewTemplateDto, example: { values: { 'driver.full_name': 'Rahim Uddin' } } },
    success: {
      status: 200,
      example: {
        en: { subject: 'Your driving licence expires on 13 December 2026', body: 'Dear Rahim Uddin, ...' },
        bn: { subject: 'আপনার ড্রাইভিং লাইসেন্সের মেয়াদ ১৩ ডিসেম্বর ২০২৬ তারিখে শেষ হবে', body: 'প্রিয় Rahim Uddin, ...' },
      },
    },
    errors: [
      { status: 404, code: 'NOT_FOUND' },
      { status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'values.document.expires_on', code: 'INVALID' }] },
    ],
  })
  preview(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string, @Body() body: PreviewTemplateDto) {
    return this.templates.preview(caller, id, body);
  }
}
