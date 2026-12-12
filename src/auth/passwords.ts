import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';

/** The most common passwords from public breach lists; any of these is refused. */
const COMMON_PASSWORDS = new Set([
  '123456',
  '12345678',
  '123456789',
  '1234567890',
  '12345',
  '1234567',
  'password',
  'password1',
  'password123',
  'qwerty',
  'qwerty123',
  'qwertyuiop',
  'abc123',
  'abcd1234',
  '111111',
  '11111111',
  '000000',
  '00000000',
  '123123',
  '123123123',
  '654321',
  '666666',
  '696969',
  '777777',
  '88888888',
  '987654321',
  'iloveyou',
  'admin',
  'admin123',
  'administrator',
  'welcome',
  'welcome1',
  'welcome123',
  'letmein',
  'monkey',
  'dragon',
  'football',
  'baseball',
  'sunshine',
  'princess',
  'starwars',
  'trustno1',
  'whatever',
  'superman',
  'batman',
  'michael',
  'shadow',
  'master',
  'login',
  'passw0rd',
  'p@ssw0rd',
  'p@ssword',
  'changeme',
  'change-me',
  'secret',
  'secret123',
  'default',
  'guest',
  'test1234',
  'testtest',
  'q1w2e3r4',
  '1q2w3e4r',
  '1qaz2wsx',
  'zaq12wsx',
  'asdfghjk',
  'asdf1234',
  'zxcvbnm',
  'zxcvbnm123',
  'computer',
  'internet',
  'bangladesh',
  'dhaka1234',
  'acme1234',
  'logistics',
  'driver123',
  'truck123',
  'fleet123',
  'letmein1',
  'hello123',
  'freedom',
  'charlie',
  'jennifer',
  'hunter2',
  'killer',
  'pokemon',
  'cheese',
  'ginger',
  'summer2026',
  'winter2026',
  'spring2026',
  'autumn2026',
  'password2026',
  'pass1234',
  'mypassword',
  'loveyou',
  'lovely',
]);

export const MIN_PASSWORD_LENGTH = 8;

export function isStrongPassword(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH && !COMMON_PASSWORDS.has(password.toLowerCase());
}

/** Hashes with argon2id; the plain password is never stored or logged. */
@Injectable()
export class PasswordService {
  hash(password: string): Promise<string> {
    return argon2.hash(password, { type: argon2.argon2id });
  }

  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }
}
