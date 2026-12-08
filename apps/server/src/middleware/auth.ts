import { createHash, randomBytes } from 'node:crypto';
import type { Request, RequestHandler, Response } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import type { Db } from '../db/client.js';
import { characters, playerSessions, users } from '../db/schema.js';
import { HttpError } from './errors.js';

export const COOKIE = 'wb_sid';
const SESSION_DAYS = 30;

export interface AuthedUser { id: string; email: string; role: string }
export interface Character { id: string; name: string }

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthedUser;
    characterId?: string;
  }
}

const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

export class Sessions {
  constructor(private db: Db, private redis: Redis | null, private secure: boolean) {}

  async create(res: Response, req: Request, userId: string) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
    await this.db.insert(playerSessions).values({
      userId, tokenHash: hashToken(token), expiresAt, ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 200),
    });
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: this.secure, expires: expiresAt, path: '/' });
  }

  async destroy(req: Request, res: Response) {
    const token = req.cookies?.[COOKIE];
    if (token) {
      const h = hashToken(token);
      await this.db.delete(playerSessions).where(eq(playerSessions.tokenHash, h));
      await this.redis?.del(`sess:${h}`).catch(() => {});
    }
    res.clearCookie(COOKIE, { path: '/' });
  }

  async lookup(token: string): Promise<AuthedUser | null> {
    const h = hashToken(token);
    const cached = await this.redis?.get(`sess:${h}`).catch(() => null);
    if (cached) return JSON.parse(cached) as AuthedUser;
    const rows = await this.db
      .select({ id: users.id, email: users.email, role: users.role, bannedUntil: users.bannedUntil })
      .from(playerSessions)
      .innerJoin(users, eq(users.id, playerSessions.userId))
      .where(and(eq(playerSessions.tokenHash, h), gt(playerSessions.expiresAt, new Date())))
      .limit(1);
    const u = rows[0];
    if (!u) return null;
    if (u.bannedUntil && u.bannedUntil > new Date()) throw new HttpError(403, 'This account is suspended');
    const user = { id: u.id, email: u.email, role: u.role };
    await this.redis?.set(`sess:${h}`, JSON.stringify(user), 'EX', 300).catch(() => {});
    return user;
  }

  /** Attaches req.user when a valid session cookie is present. */
  middleware(): RequestHandler {
    return async (req, _res, next) => {
      try {
        const token = req.cookies?.[COOKIE];
        if (typeof token === 'string' && token.length < 100) req.user = (await this.lookup(token)) ?? undefined;
        next();
      } catch (e) {
        next(e);
      }
    };
  }
}

export const requireUser: RequestHandler = (req, _res, next) => {
  if (!req.user) return next(new HttpError(401, 'Please log in'));
  next();
};

export function requireCharacter(db: Db): RequestHandler {
  return async (req, _res, next) => {
    try {
      if (!req.user) throw new HttpError(401, 'Please log in');
      const [c] = await db.select({ id: characters.id }).from(characters).where(eq(characters.userId, req.user.id)).limit(1);
      if (!c) throw new HttpError(409, 'Create a character first', 'no_character');
      req.characterId = c.id;
      next();
    } catch (e) {
      next(e);
    }
  };
}

/** Rejects cross-site form posts: state-changing requests must be JSON. */
export const requireJson: RequestHandler = (req, _res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD' && !req.is('application/json')) {
    return next(new HttpError(415, 'Send JSON'));
  }
  next();
};
