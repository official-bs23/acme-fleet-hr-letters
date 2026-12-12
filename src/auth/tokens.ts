import { createHash, randomBytes } from 'node:crypto';
import { CallerContext, Role } from '../common/caller-context';
import { Language } from '../common/language';

/** Claims inside the access token. */
export interface AccessTokenClaims {
  sub: string;
  cid: string;
  role: Role;
  did: string | null;
  lang: Language;
}

export function toClaims(caller: CallerContext): AccessTokenClaims {
  return { sub: caller.userId, cid: caller.companyId, role: caller.role, did: caller.driverId, lang: caller.language };
}

export function fromClaims(claims: AccessTokenClaims): CallerContext {
  return { userId: claims.sub, companyId: claims.cid, role: claims.role, driverId: claims.did, language: claims.lang };
}

/** A random opaque refresh token; only its SHA-256 hash is stored. */
export function newRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
