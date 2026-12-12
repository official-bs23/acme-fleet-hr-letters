import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CallerContext } from '../common/caller-context';
import { ApiDoc } from '../openapi/api-doc.decorator';
import { Caller, Public } from './auth.decorators';
import { LoginDto, RefreshDto } from './auth.dto';
import { AuthService } from './auth.service';
import { LoginThrottlerGuard } from './login-throttler.guard';

const TOKEN_EXAMPLE = {
  access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.example.signature',
  token_type: 'Bearer',
  expires_in: 900,
  refresh_token: 'k3Jd9xQm2...opaque',
  refresh_expires_at: '2026-12-20T03:00:00.000Z',
};

@ApiTags('Auth')
@Controller('api/v1/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @Public()
  @HttpCode(200)
  @UseGuards(LoginThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiDoc(
    {
      summary: 'Sign in with email and password',
      request: { type: LoginDto, example: { email: 'manager@dhaka-movers.example', password: 'a-long-pass-phrase' } },
      success: { status: 200, example: TOKEN_EXAMPLE },
      errors: [
        { status: 401, code: 'INVALID_CREDENTIALS' },
        { status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'email', code: 'INVALID' }] },
        { status: 429, code: 'TOO_MANY_REQUESTS' },
      ],
    },
    false,
  )
  login(@Body() body: LoginDto) {
    return this.auth.login(body.email, body.password);
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  @ApiDoc(
    {
      summary: 'Swap a refresh token for a new token pair (the old one stops working)',
      request: { type: RefreshDto, example: { refresh_token: 'k3Jd9xQm2...opaque' } },
      success: { status: 200, example: TOKEN_EXAMPLE },
      errors: [
        { status: 401, code: 'UNAUTHENTICATED' },
        { status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'refresh_token', code: 'REQUIRED' }] },
      ],
    },
    false,
  )
  refresh(@Body() body: RefreshDto) {
    return this.auth.refresh(body.refresh_token);
  }

  @Post('logout')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiDoc({
    summary: 'Sign out: the refresh token is revoked',
    request: { type: RefreshDto, example: { refresh_token: 'k3Jd9xQm2...opaque' } },
    success: { status: 204, description: 'Signed out' },
    errors: [{ status: 422, code: 'VALIDATION_FAILED', fields: [{ field: 'refresh_token', code: 'REQUIRED' }] }],
  })
  async logout(@Caller() caller: CallerContext, @Body() body: RefreshDto): Promise<void> {
    await this.auth.logout(caller, body.refresh_token);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiDoc({
    summary: 'Who am I',
    success: {
      status: 200,
      example: {
        id: '01938f2e-0000-7000-8000-000000000001',
        company_id: '01938f2e-0000-7000-8000-000000000002',
        role: 'fleet_manager',
        preferred_language: 'en',
        driver_id: null,
      },
    },
  })
  me(@Caller() caller: CallerContext) {
    return this.auth.me(caller);
  }
}
