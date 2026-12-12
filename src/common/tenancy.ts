import { and, eq, SQL } from 'drizzle-orm';
import { PgColumn } from 'drizzle-orm/pg-core';
import { CallerContext } from './caller-context';

/**
 * Every read and write of company data goes through this filter. The company always comes from the
 * verified token, never from the request, so another company's rows are simply not found (404).
 */
export function inCompany(
  table: { companyId: PgColumn },
  ctx: Pick<CallerContext, 'companyId'>,
  ...conditions: (SQL | undefined)[]
): SQL {
  return and(eq(table.companyId, ctx.companyId), ...conditions) as SQL;
}
