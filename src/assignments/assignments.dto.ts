import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsUUID } from 'class-validator';
import { PageQueryDto } from '../common/pagination';
import { IsIsoDate } from '../common/validators';

export const ASSIGNMENT_STATUSES = ['active', 'cancelled', 'ended'] as const;

export class CreateAssignmentDto {
  @ApiProperty({ format: 'uuid', example: '01938f2e-0000-7000-8000-000000000011' })
  @IsNotEmpty()
  @IsUUID()
  driver_id!: string;

  @ApiProperty({ format: 'uuid', example: '01938f2e-0000-7000-8000-000000000021' })
  @IsNotEmpty()
  @IsUUID()
  truck_id!: string;

  @ApiProperty({ format: 'date', example: '2026-12-13', description: 'First day (Dhaka date), today or later' })
  @IsNotEmpty()
  @IsIsoDate()
  starts_on!: string;

  @ApiProperty({ format: 'date', example: '2026-12-17', description: 'Last day (Dhaka date), inclusive' })
  @IsNotEmpty()
  @IsIsoDate()
  ends_on!: string;
}

export class ListAssignmentsQuery extends PageQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  driver_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  truck_id?: string;

  @ApiPropertyOptional({ enum: ASSIGNMENT_STATUSES })
  @IsOptional()
  @IsIn(ASSIGNMENT_STATUSES)
  status?: (typeof ASSIGNMENT_STATUSES)[number];
}
