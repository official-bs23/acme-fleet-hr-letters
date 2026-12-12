import { Controller, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Caller, Roles } from '../auth/auth.decorators';
import { CallerContext } from '../common/caller-context';
import { ParseIdPipe } from '../common/validators';
import { ApiDoc } from '../openapi/api-doc.decorator';
import { LETTER_EXAMPLE, pageExample } from '../openapi/examples';
import { ListLettersQuery } from './letters.dto';
import { LettersService } from './letters.service';
import { PRINT_CONTENT_SECURITY_POLICY } from './print-view';

const STAFF_LETTER_EXAMPLE = {
  ...LETTER_EXAMPLE,
  mail: { status: 'sent', attempts: 1, next_attempt_at: null, last_error_code: null },
};

@ApiTags('Letters')
@ApiBearerAuth()
@Controller('api/v1/letters')
@Roles('hr_officer')
export class LettersController {
  constructor(private readonly letters: LettersService) {}

  @Get()
  @ApiDoc({
    summary: 'List issued letters with their mail state (filter status=failed to see mail that gave up)',
    success: { status: 200, example: pageExample(STAFF_LETTER_EXAMPLE) },
    errors: [{ status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'status', code: 'NOT_ALLOWED' }] }],
  })
  list(@Caller() caller: CallerContext, @Query() query: ListLettersQuery) {
    return this.letters.list(caller, query);
  }

  @Get(':id')
  @ApiDoc({
    summary: 'Get one letter',
    success: { status: 200, example: STAFF_LETTER_EXAMPLE },
    errors: [{ status: 404, code: 'NOT_FOUND' }],
  })
  get(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.letters.get(caller, id);
  }

  @Get(':id/print')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Content-Security-Policy', PRINT_CONTENT_SECURITY_POLICY)
  @ApiDoc({
    summary: 'Print-ready HTML of the letter in its language, with the Bangla font embedded',
    success: {
      status: 200,
      contentType: 'text/html',
      example: '<!DOCTYPE html><html lang="bn">...<h1>আপনার ড্রাইভিং লাইসেন্সের মেয়াদ ...</h1>...</html>',
    },
    errors: [{ status: 404, code: 'NOT_FOUND' }],
  })
  print(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.letters.printHtml(caller, id);
  }

  @Post(':id/retry')
  @HttpCode(200)
  @ApiDoc({
    summary: 'Send a failed letter again (the same letter; no new letter is created)',
    success: {
      status: 200,
      example: {
        ...STAFF_LETTER_EXAMPLE,
        status: 'queued',
        mail: { ...STAFF_LETTER_EXAMPLE.mail, status: 'pending', attempts: 0 },
      },
    },
    errors: [
      { status: 404, code: 'NOT_FOUND' },
      { status: 409, code: 'LETTER_NOT_FAILED' },
    ],
  })
  retry(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.letters.retry(caller, id);
  }
}
