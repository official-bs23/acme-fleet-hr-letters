import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID, Matches } from 'class-validator';
import { PageQueryDto } from '../common/pagination';
import { LETTER_TYPE_PATTERN } from '../letter-templates/letter-templates.dto';

export const LETTER_STATUSES = ['queued', 'sent', 'failed'] as const;

export class ListLettersQuery extends PageQueryDto {
  @ApiPropertyOptional({ enum: LETTER_STATUSES })
  @IsOptional()
  @IsIn(LETTER_STATUSES)
  status?: (typeof LETTER_STATUSES)[number];

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  driver_id?: string;

  @ApiPropertyOptional({ example: 'licence_expiry_warning' })
  @IsOptional()
  @Matches(LETTER_TYPE_PATTERN)
  letter_type?: string;
}
