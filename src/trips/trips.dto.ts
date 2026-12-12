import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PageQueryDto } from '../common/pagination';
import { NormalizeText } from '../common/text';

export const TRIP_STATUSES = ['in_progress', 'completed', 'cancelled'] as const;

export class StartTripDto {
  @ApiProperty({ example: 'Chattogram Port', maxLength: 200 })
  @NormalizeText()
  @IsNotEmpty()
  @IsString()
  @MaxLength(200)
  origin!: string;

  @ApiProperty({ example: 'Tejgaon, Dhaka', maxLength: 200 })
  @NormalizeText()
  @IsNotEmpty()
  @IsString()
  @MaxLength(200)
  destination!: string;
}

export class MyTripsQuery extends PageQueryDto {
  @ApiPropertyOptional({ enum: TRIP_STATUSES })
  @IsOptional()
  @IsIn(TRIP_STATUSES)
  status?: (typeof TRIP_STATUSES)[number];
}

export class ListTripsQuery extends MyTripsQuery {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  driver_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  truck_id?: string;
}
