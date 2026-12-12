import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { and, eq, isNull } from 'drizzle-orm';
import { CallerContext } from '../common/caller-context';
import { Clock } from '../common/clock';
import { AppError, notFound, unauthenticated } from '../common/errors';
import { APP_CONFIG, AppConfig } from '../config/config';
import { DATABASE, Database } from '../database/database';
import { drivers, refreshTokens, users } from '../database/schema';
import { PasswordService } from './passwords';
import { hashToken, newRefreshToken, toClaims } from './tokens';

export interface TokenPair {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
  refresh_expires_at: Date;
}

type UserRow = typeof users.$inferSelect;

@Injectable()
export class AuthService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly jwt: JwtService,
    private readonly passwords: PasswordService,
    private readonly clock: Clock,
  ) {}

  async login(email: string, password: string): Promise<TokenPair> {
    const [user] = await this.db.select().from(users).where(eq(users.email, email));
    const valid = user ? await this.passwords.verify(user.passwordHash, password) : false;
    if (!user || !valid) throw new AppError(401, 'INVALID_CREDENTIALS');
    return this.issue(user);
  }

  /** Swaps a refresh token for a new pair. A token that was already used revokes every session of that user. */
  async refresh(refreshToken: string): Promise<TokenPair> {
    const [stored] = await this.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, hashToken(refreshToken)));
    if (!stored) throw unauthenticated();
    const now = this.clock.now();
    if (stored.revokedAt) {
      await this.revokeAll(stored.userId, now);
      throw unauthenticated();
    }
    if (stored.expiresAt <= now) throw unauthenticated();
    const revoked = await this.db
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(and(eq(refreshTokens.id, stored.id), isNull(refreshTokens.revokedAt)))
      .returning({ id: refreshTokens.id });
    if (revoked.length === 0) throw unauthenticated();
    const [user] = await this.db.select().from(users).where(eq(users.id, stored.userId));
    return this.issue(user);
  }

  async logout(caller: CallerContext, refreshToken: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: this.clock.now() })
      .where(
        and(
          eq(refreshTokens.tokenHash, hashToken(refreshToken)),
          eq(refreshTokens.userId, caller.userId),
          isNull(refreshTokens.revokedAt),
        ),
      );
  }

  async me(caller: CallerContext) {
    const [user] = await this.db
      .select({
        id: users.id,
        company_id: users.companyId,
        role: users.role,
        preferred_language: users.preferredLanguage,
      })
      .from(users)
      .where(and(eq(users.id, caller.userId), eq(users.companyId, caller.companyId)));
    if (!user) throw notFound();
    return { ...user, driver_id: caller.driverId };
  }

  private async revokeAll(userId: string, now: Date): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }

  private async issue(user: UserRow): Promise<TokenPair> {
    const [driver] =
      user.role === 'driver'
        ? await this.db.select({ id: drivers.id }).from(drivers).where(eq(drivers.userId, user.id))
        : [];
    const caller: CallerContext = {
      userId: user.id,
      companyId: user.companyId,
      role: user.role,
      driverId: driver?.id ?? null,
      language: user.preferredLanguage,
    };
    const accessToken = await this.jwt.signAsync(toClaims(caller), {
      expiresIn: this.config.accessTokenTtlSeconds,
      algorithm: 'HS256',
    });
    const refreshToken = newRefreshToken();
    const expiresAt = new Date(this.clock.now().getTime() + this.config.refreshTokenTtlDays * 86_400_000);
    await this.db
      .insert(refreshTokens)
      .values({ companyId: user.companyId, userId: user.id, tokenHash: hashToken(refreshToken), expiresAt });
    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: this.config.accessTokenTtlSeconds,
      refresh_token: refreshToken,
      refresh_expires_at: expiresAt,
    };
  }
}
