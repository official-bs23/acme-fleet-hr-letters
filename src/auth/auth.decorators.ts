import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { CallerContext, Role } from '../common/caller-context';
import { unauthenticated } from '../common/errors';
import { ApiRequest } from '../common/http';

export const IS_PUBLIC = 'acme:isPublic';
export const ROLES_KEY = 'acme:roles';

/** Marks a route that needs no token (sign-in and refresh only). */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC, true);

/** Limits a controller or route to the given roles; anyone else gets 403. */
export const Roles = (...roles: Role[]): MethodDecorator & ClassDecorator => SetMetadata(ROLES_KEY, roles);

/** The verified caller, taken from the access token. */
export const Caller = createParamDecorator((_data: unknown, context: ExecutionContext): CallerContext => {
  const caller = context.switchToHttp().getRequest<ApiRequest>().caller;
  if (!caller) throw unauthenticated();
  return caller;
});
