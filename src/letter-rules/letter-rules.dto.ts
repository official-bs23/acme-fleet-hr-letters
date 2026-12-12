import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageQueryDto } from '../common/pagination';
import { NormalizeText } from '../common/text';
import { LETTER_TYPE_PATTERN } from '../letter-templates/letter-templates.dto';
import { Conditions, Trigger, TRIGGERS } from './rule-logic';

export class CreateLetterRuleDto {
  @ApiProperty({ example: 'Licence expires within 30 days', maxLength: 200 })
  @NormalizeText()
  @IsNotEmpty()
  @IsString()
  @MaxLength(200)
  name!: string;

  @ApiProperty({ example: 'licence_expiry_warning', description: 'Must match the template letter type' })
  @NormalizeText()
  @IsNotEmpty()
  @Matches(LETTER_TYPE_PATTERN)
  letter_type!: string;

  @ApiProperty({ enum: TRIGGERS, example: 'driver_licence_expiry' })
  @IsNotEmpty()
  @IsIn(TRIGGERS)
  trigger!: Trigger;

  @ApiProperty({
    description:
      'All conditions must hold. Facts: days_until_expiry, is_expired, driver_language for expiry triggers; ' +
      'blocked_count, driver_language for blocked_attempts. Operators: eq, ne, lt, lte, gt, gte. At most 10.',
    example: { all: [{ fact: 'days_until_expiry', op: 'lte', value: 30 }] },
  })
  @IsNotEmpty()
  @IsObject()
  conditions!: Conditions;

  @ApiProperty({ format: 'uuid', example: '01938f2e-0000-7000-8000-000000000051' })
  @IsNotEmpty()
  @IsUUID()
  template_id!: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 60, default: 5, description: 'Working days (Sunday to Thursday)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  cooldown_working_days?: number;
}

export class UpdateLetterRuleDto extends PartialType(CreateLetterRuleDto) {}

export class ListRulesQuery extends PageQueryDto {
  @ApiPropertyOptional({ enum: TRIGGERS })
  @IsOptional()
  @IsIn(TRIGGERS)
  trigger?: Trigger;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Type(() => String)
  @IsIn(['true', 'false'])
  is_active?: string;
}
