import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { PageQueryDto } from '../common/pagination';

export class ExpiringQuery extends PageQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 365, default: 30, example: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  within_days: number = 30;
}
