import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Store } from './db';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
const PARAMS = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64, PARAMS);
  return `scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [algo, N, r, p, salt, hash] = stored.split('$');
  if (algo !== 'scrypt') return false;
  const expected = Buffer.from(hash, 'base64');
  const key = await scrypt(pw, Buffer.from(salt, 'base64'), expected.length, { N: Number(N), r: Number(r), p: Number(p), maxmem: PARAMS.maxmem });
  return timingSafeEqual(key, expected);
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export class Sessions {
  constructor(private store: Store, private days: number) {}

  create(): string {
    const token = randomBytes(32).toString('base64url');
    this.store.db.prepare('INSERT INTO sessions(token_hash, expires) VALUES(?, ?)').run(sha(token), Date.now() + this.days * 86_400_000);
    this.store.db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
    return token;
  }

  valid(token: string | undefined): boolean {
    if (!token) return false;
    const row = this.store.db.prepare('SELECT expires FROM sessions WHERE token_hash = ?').get(sha(token)) as { expires: number } | undefined;
    return !!row && row.expires > Date.now();
  }

  revoke(token: string | undefined): void {
    if (token) this.store.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token));
  }

  revokeAll(): void {
    this.store.db.exec('DELETE FROM sessions');
  }
}
