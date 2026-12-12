import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PageQueryDto } from '../common/pagination';
import { NormalizeText } from '../common/text';
import { IsIsoDate } from '../common/validators';

export const TRUCK_STATUSES = ['active', 'retired'] as const;
export type TruckStatus = (typeof TRUCK_STATUSES)[number];

export class CreateTruckDto {
  @ApiProperty({ example: 'DHAKA-METRO-TA-11-2345', maxLength: 40 })
  @NormalizeText()
  @IsNotEmpty()
  @Matches(/^[A-Z0-9-]{3,40}$/)
  registration_number!: string;

  @ApiProperty({ example: '2027-03-31', format: 'date' })
  @IsNotEmpty()
  @IsIsoDate()
  registration_expires_on!: string;

  @ApiProperty({ example: '2027-01-15', format: 'date' })
  @IsNotEmpty()
  @IsIsoDate()
  insurance_expires_on!: string;

  @ApiPropertyOptional({ enum: TRUCK_STATUSES, default: 'active' })
  @IsOptional()
  @IsIn(TRUCK_STATUSES)
  status?: TruckStatus;
}

export class UpdateTruckDto extends PartialType(CreateTruckDto) {}

export class ListTrucksQuery extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Search the registration number', example: 'TA-11' })
  @NormalizeText()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  q?: string;

  @ApiPropertyOptional({ enum: TRUCK_STATUSES })
  @IsOptional()
  @IsIn(TRUCK_STATUSES)
  status?: TruckStatus;
}
