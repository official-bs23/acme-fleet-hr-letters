import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ROLES, Role } from '../common/caller-context';
import { forbidden, unauthenticated } from '../common/errors';
import { ApiRequest } from '../common/http';
import { IS_PUBLIC, ROLES_KEY } from './auth.decorators';
import { AccessTokenClaims, fromClaims } from './tokens';

function isClaims(value: unknown): value is AccessTokenClaims {
  const claims = value as Partial<AccessTokenClaims> | null;
  return (
    !!claims &&
    typeof claims.sub === 'string' &&
    typeof claims.cid === 'string' &&
    ROLES.includes(claims.role as Role) &&
    (claims.lang === 'en' || claims.lang === 'bn')
  );
}

/**
 * Deny by default: every route needs a valid access token unless marked @Public().
 * A valid token with the wrong role gets 403; a missing, bad or expired token gets 401.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;
    const request = context.switchToHttp().getRequest<ApiRequest>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw unauthenticated();
    const claims = await this.jwt.verifyAsync<object>(token, { algorithms: ['HS256'] }).catch(() => null);
    if (!isClaims(claims)) throw unauthenticated();
    request.caller = fromClaims(claims);
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, targets);
    if (roles && !roles.includes(request.caller.role)) throw forbidden();
    return true;
  }
}
