import { PipeTransform } from '@nestjs/common';
import { ValidateBy, ValidationOptions } from 'class-validator';
import { isStrongPassword } from '../auth/passwords';
import { isIsoDate } from './dates';
import { notFound } from './errors';
import { isUuid } from './ids';

/** A real calendar date written as YYYY-MM-DD. */
export const IsIsoDate = (options?: ValidationOptions): PropertyDecorator =>
  ValidateBy({ name: 'isIsoDate', validator: { validate: (value) => isIsoDate(value) } }, options);

/** At least 8 characters and not on the common-password list. */
export const IsStrongPassword = (options?: ValidationOptions): PropertyDecorator =>
  ValidateBy(
    {
      name: 'isStrongPassword',
      validator: { validate: (value) => typeof value === 'string' && isStrongPassword(value) },
    },
    options,
  );

/** Path ids that are not UUIDs cannot exist, so they answer 404 like any unknown id. */
export class ParseIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isUuid(value)) throw notFound();
    return value.toLowerCase();
  }
}
