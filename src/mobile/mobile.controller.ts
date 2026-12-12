import { Body, Controller, Get, Param, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Caller, Roles } from '../auth/auth.decorators';
import { CallerContext } from '../common/caller-context';
import { ApiRequest } from '../common/http';
import { PageQueryDto } from '../common/pagination';
import { ParseIdPipe } from '../common/validators';
import { Transaction } from '../database/database';
import {
  fingerprint,
  IdempotencyService,
  parseIdempotencyKey,
  REPLAYED_HEADER,
} from '../idempotency/idempotency.service';
import { LettersService } from '../letters/letters.service';
import { ApiDoc, ErrorExample } from '../openapi/api-doc.decorator';
import { DOCUMENT_STATUS_EXAMPLE, EXAMPLE_IDS, LETTER_EXAMPLE, pageExample, TRIP_EXAMPLE } from '../openapi/examples';
import { MyTripsQuery, StartTripDto } from '../trips/trips.dto';
import { TripsService } from '../trips/trips.service';
import { MobileService } from './mobile.service';

const KEY_ERRORS: ErrorExample[] = [
  { status: 409, code: 'IDEMPOTENCY_KEY_REUSED' },
  { status: 409, code: 'REQUEST_IN_PROGRESS' },
  { status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'Idempotency-Key', code: 'REQUIRED' }] },
];

const MOBILE_LETTER_EXAMPLE = {
  id: LETTER_EXAMPLE.id,
  letter_type: LETTER_EXAMPLE.letter_type,
  language: LETTER_EXAMPLE.language,
  subject: LETTER_EXAMPLE.subject,
  body: LETTER_EXAMPLE.body,
  read: false,
  read_at: null,
  created_at: LETTER_EXAMPLE.created_at,
};

const HOME_EXAMPLE = {
  today: '2026-12-13',
  profile: {
    id: EXAMPLE_IDS.driver,
    full_name: 'Abdul Karim',
    full_name_bn: 'আবদুল করিম',
    licence_number: 'DK-0123456789',
    preferred_language: 'bn',
  },
  documents: { licence: DOCUMENT_STATUS_EXAMPLE },
  assignment: {
    id: EXAMPLE_IDS.assignment,
    starts_on: '2026-12-13',
    ends_on: '2026-12-17',
    truck: {
      id: EXAMPLE_IDS.truck,
      registration_number: 'DHAKA-METRO-TA-11-2345',
      documents: {
        registration: { expires_on: '2027-03-31', status: 'valid', days_left: 108 },
        insurance: { expires_on: '2026-12-20', status: 'expiring', days_left: 7 },
      },
    },
  },
  current_trip: TRIP_EXAMPLE,
  unread_letters: 1,
};

/**
 * Mobile API for drivers, version 1. Fields are only ever added in v1, never renamed or removed.
 * Every POST needs an Idempotency-Key header; a retry with the same key replays the first answer.
 */
@ApiTags('Mobile v1 (drivers)')
@ApiBearerAuth()
@Controller('api/mobile/v1')
@Roles('driver')
export class MobileController {
  constructor(
    private readonly mobile: MobileService,
    private readonly trips: TripsService,
    private readonly letters: LettersService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('home')
  @ApiDoc({
    summary: 'Home screen in one call: profile, document status, assignment, trip in progress, unread letters',
    success: { status: 200, example: HOME_EXAMPLE },
    errors: [{ status: 404, code: 'NOT_FOUND' }],
  })
  home(@Caller() caller: CallerContext) {
    return this.mobile.home(caller);
  }

  @Get('trips')
  @ApiDoc({
    summary: 'My trips, newest first (paged)',
    success: { status: 200, example: pageExample(TRIP_EXAMPLE) },
    errors: [{ status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'per_page', code: 'OUT_OF_RANGE' }] }],
  })
  myTrips(@Caller() caller: CallerContext, @Query() query: MyTripsQuery) {
    return this.trips.listMine(caller, query);
  }

  @Get('trips/:id')
  @ApiDoc({
    summary: 'One of my trips',
    success: { status: 200, example: TRIP_EXAMPLE },
    errors: [{ status: 404, code: 'NOT_FOUND' }],
  })
  myTrip(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.trips.getMine(caller, id);
  }

  @Post('trips')
  @ApiDoc({
    summary: "Start a trip on today's assignment (refused if a document has expired, Dhaka time)",
    idempotent: true,
    request: { type: StartTripDto, example: { origin: 'Chattogram Port', destination: 'Tejgaon, Dhaka' } },
    success: { status: 201, example: TRIP_EXAMPLE },
    errors: [
      {
        status: 409,
        code: 'DOCUMENT_EXPIRED',
        fields: [{ field: 'insurance', code: 'EXPIRED', meta: { expires_on: '2026-12-12' } }],
      },
      { status: 409, code: 'NO_ACTIVE_ASSIGNMENT' },
      { status: 409, code: 'TRIP_ALREADY_IN_PROGRESS' },
      ...KEY_ERRORS,
    ],
  })
  startTrip(
    @Caller() caller: CallerContext,
    @Body() body: StartTripDto,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.idempotent(caller, request, response, body, 201, async () => {
      const plan = await this.trips.planStart(caller);
      return (tx) => this.trips.start(tx, caller, plan, body);
    });
  }

  @Post('trips/:id/complete')
  @ApiDoc({
    summary: 'Complete my trip in progress',
    idempotent: true,
    success: {
      status: 200,
      example: { ...TRIP_EXAMPLE, status: 'completed', completed_at: '2026-12-13T09:30:00.000Z' },
    },
    errors: [{ status: 404, code: 'NOT_FOUND' }, { status: 409, code: 'TRIP_NOT_IN_PROGRESS' }, ...KEY_ERRORS],
  })
  completeTrip(
    @Caller() caller: CallerContext,
    @Param('id', ParseIdPipe) id: string,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.idempotent(caller, request, response, {}, 200, async () => {
      await this.trips.getMine(caller, id);
      return (tx) => this.trips.complete(tx, caller, id);
    });
  }

  @Get('letters')
  @ApiDoc({
    summary: 'My letters, newest first, with read state (paged)',
    success: { status: 200, example: pageExample(MOBILE_LETTER_EXAMPLE) },
    errors: [{ status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'page', code: 'OUT_OF_RANGE' }] }],
  })
  myLetters(@Caller() caller: CallerContext, @Query() query: PageQueryDto) {
    return this.letters.listMine(caller, query);
  }

  @Get('letters/:id')
  @ApiDoc({
    summary: 'One of my letters',
    success: { status: 200, example: MOBILE_LETTER_EXAMPLE },
    errors: [{ status: 404, code: 'NOT_FOUND' }],
  })
  myLetter(@Caller() caller: CallerContext, @Param('id', ParseIdPipe) id: string) {
    return this.letters.getMine(caller, id);
  }

  @Post('letters/:id/read')
  @ApiDoc({
    summary: 'Mark my letter read (the first read time is kept)',
    idempotent: true,
    success: { status: 200, example: { ...MOBILE_LETTER_EXAMPLE, read: true, read_at: '2026-12-13T04:00:00.000Z' } },
    errors: [{ status: 404, code: 'NOT_FOUND' }, ...KEY_ERRORS],
  })
  readLetter(
    @Caller() caller: CallerContext,
    @Param('id', ParseIdPipe) id: string,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.idempotent(caller, request, response, {}, 200, async () => {
      await this.letters.getMine(caller, id);
      return (tx) => this.letters.markRead(tx, caller, id);
    });
  }

  /**
   * Replays a stored answer for a repeated key; otherwise runs the checks (which may record a
   * compliance block), then writes the effect and the key in one transaction.
   */
  private async idempotent(
    caller: CallerContext,
    request: ApiRequest,
    response: Response,
    body: object,
    status: number,
    prepare: () => Promise<(tx: Transaction) => Promise<unknown>>,
  ): Promise<unknown> {
    const key = parseIdempotencyKey(request.headers['idempotency-key']);
    const path = request.originalUrl.split('?')[0];
    const hash = fingerprint(request.method, path, body);
    let stored = await this.idempotency.lookup(caller, key, hash);
    if (!stored) {
      const work = await prepare();
      stored = await this.idempotency.run(caller, key, { method: request.method, path, hash }, async (tx) => ({
        status,
        body: await work(tx),
      }));
    }
    response.status(stored.status);
    if (stored.replayed) response.setHeader(REPLAYED_HEADER, 'true');
    return stored.body;
  }
}
