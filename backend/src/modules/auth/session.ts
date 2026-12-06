import { randomBytes } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import type { AppConfig } from '../../config/index.ts';
import type { Db } from '../../db/client.ts';
import { AppError } from '../../shared/errors.ts';
import { nowIsoShanghai } from '../../shared/time.ts';
import {
  SESSION_COOKIE_NAME,
  generateSessionToken,
  hashSessionToken,
  parseCookies,
  timingSafeStringEqual
} from './crypto.ts';
import {
  findActiveSessionByTokenHash,
  insertSession,
  listActiveSessionsForUser,
  revokeAllOtherSessions,
  revokeSessionById,
  revokeSessionByTokenHash,
  touchSession
} from './repository.ts';
import type { AuthSessionView, RequestAuthContext, RequestClientMeta } from './service.ts';

const DEFAULT_SESSION_TTL_SEC = 7 * 24 * 3600;

function computeExpiresAt(config: AppConfig): string {
  const ttlSec = config.authSessionTtlSec ?? DEFAULT_SESSION_TTL_SEC;
  return nowIsoShanghai(new Date(Date.now() + ttlSec * 1000));
}

/** 创建并持久化一条登录会话，返回会话 id 与明文 token。 */
export function createSessionRecord(
  db: Db,
  config: AppConfig,
  userId: string,
  meta: RequestClientMeta
): { sessionId: string; token: string } {
  const now = nowIsoShanghai();
  const expiresAt = computeExpiresAt(config);
  const sessionId = `sess_${randomBytes(8).toString('hex')}`;
  const token = generateSessionToken();
  insertSession(db, {
    id: sessionId,
    tokenHash: hashSessionToken(token),
    userId,
    userAgent: meta.userAgent.slice(0, 240),
    ipAddress: meta.ipAddress.slice(0, 64),
    createdAt: now,
    lastSeenAt: now,
    expiresAt
  });
  return { sessionId, token };
}

/** 从请求头解析 Cookie 会话或兼容 Bearer Token。 */
export function authenticateRequest(
  db: Db,
  config: AppConfig,
  headers: IncomingHttpHeaders
): RequestAuthContext {
  const cookies = parseCookies(headers.cookie);
  const sessionToken = cookies[SESSION_COOKIE_NAME];
  if (sessionToken) {
    const now = nowIsoShanghai();
    const row = findActiveSessionByTokenHash(db, hashSessionToken(sessionToken), now);
    if (row) {
      const lastSeenMs = Date.parse(row.lastSeenAt);
      if (Number.isNaN(lastSeenMs) || Date.now() - lastSeenMs > 60_000) {
        touchSession(db, row.sessionId, now);
      }
      return {
        authenticated: true,
        method: 'cookie',
        user: {
          id: row.userId,
          username: row.username,
          nickname: row.nickname,
          role: row.role
        },
        sessionId: row.sessionId
      };
    }
  }

  const authHeader = headers.authorization;
  if (
    config.authToken !== null &&
    typeof authHeader === 'string' &&
    authHeader.startsWith('Bearer ')
  ) {
    const candidate = authHeader.slice('Bearer '.length);
    if (timingSafeStringEqual(candidate, config.authToken)) {
      return {
        authenticated: true,
        method: 'bearer',
        user: {
          id: config.demoUserId,
          username: config.demoUserId,
          nickname: config.demoUserId,
          role: 'admin'
        },
        sessionId: null
      };
    }
  }

  return {
    authenticated: false,
    method: null,
    user: null,
    sessionId: null
  };
}

/** 吊销当前请求 Cookie 对应的服务端会话。 */
export function logoutSession(db: Db, cookieHeader: string | string[] | undefined): void {
  const cookies = parseCookies(cookieHeader);
  const sessionToken = cookies[SESSION_COOKIE_NAME];
  if (!sessionToken) {
    return;
  }
  revokeSessionByTokenHash(db, hashSessionToken(sessionToken), nowIsoShanghai());
}

/** 获取指定用户的活跃设备会话列表。 */
export function getUserSessions(
  db: Db,
  userId: string,
  currentSessionId: string | null
): AuthSessionView[] {
  const now = nowIsoShanghai();
  return listActiveSessionsForUser(db, userId, now).map((row) => ({
    ...row,
    isCurrent: currentSessionId !== null && row.id === currentSessionId
  }));
}

/** 吊销指定会话（限定本人 userId）。 */
export function revokeUserSession(db: Db, userId: string, targetSessionId: string): void {
  const changed = revokeSessionById(db, targetSessionId, userId, nowIsoShanghai());
  if (changed === 0) {
    throw new AppError('AUTH_SESSION_NOT_FOUND', 404, '会话不存在或已失效', { field: 'id' });
  }
}

/** 踢出除当前会话外的全部设备。 */
export function revokeOtherUserSessions(
  db: Db,
  userId: string,
  currentSessionId: string | null
): number {
  if (!currentSessionId) {
    return 0;
  }
  return revokeAllOtherSessions(db, userId, currentSessionId, nowIsoShanghai());
}
