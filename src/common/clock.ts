import { Injectable } from '@nestjs/common';
import { IsoDate, toDhakaDate } from './dates';

/** The single source of "now". Tests replace it with a fixed clock. */
export abstract class Clock {
  abstract now(): Date;

  todayInDhaka(): IsoDate {
    return toDhakaDate(this.now());
  }
}

@Injectable()
export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}
