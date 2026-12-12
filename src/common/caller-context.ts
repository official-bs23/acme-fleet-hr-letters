import { Language } from './language';

export const ROLES = ['fleet_manager', 'hr_officer', 'driver'] as const;
export type Role = (typeof ROLES)[number];

/** Who is calling, taken from the verified access token only. */
export interface CallerContext {
  userId: string;
  companyId: string;
  role: Role;
  driverId: string | null;
  language: Language;
}
