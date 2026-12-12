import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { AnyColumn, asc, desc, SQL } from 'drizzle-orm';
import { validationError } from './errors';

export class PageQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1, example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20, example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  per_page: number = 20;

  @ApiPropertyOptional({ description: 'Field to sort by; prefix with - for descending.', example: '-created_at' })
  @IsOptional()
  @IsString()
  @Matches(/^-?[a-z_]+$/)
  sort?: string;
}

export interface Page<T> {
  data: T[];
  meta: { page: number; per_page: number; total: number; total_pages: number };
}

export function toPage<T>(data: T[], total: number, query: PageQueryDto): Page<T> {
  return {
    data,
    meta: { page: query.page, per_page: query.per_page, total, total_pages: Math.ceil(total / query.per_page) },
  };
}

export function pageWindow(query: PageQueryDto): { limit: number; offset: number } {
  return { limit: query.per_page, offset: (query.page - 1) * query.per_page };
}

/** Turns `-created_at` into an ORDER BY using only the allowed columns; anything else is a 422. */
export function orderBy(sort: string | undefined, allowed: Record<string, AnyColumn>, fallback: string): SQL {
  const value = sort ?? fallback;
  const descending = value.startsWith('-');
  const column = allowed[descending ? value.slice(1) : value];
  if (!column) throw validationError([{ field: 'sort', code: 'NOT_ALLOWED' }]);
  return descending ? desc(column) : asc(column);
}

/** Escapes LIKE wildcards and normalises Unicode so Bangla text matches as typed. */
export function searchPattern(q: string): string {
  return `%${q.normalize('NFC').replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}
