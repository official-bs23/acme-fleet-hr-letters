import { Request } from 'express';
import { CallerContext } from './caller-context';
import { Language, resolveLanguage } from './language';

/** Express request with the values this API attaches. */
export interface ApiRequest extends Request {
  caller?: CallerContext;
  requestId?: string;
}

/** Accept-Language first, then the signed-in user's preferred language, then English. */
export function requestLanguage(request: ApiRequest): Language {
  return resolveLanguage(request.headers['accept-language'], request.caller?.language ?? 'en');
}
