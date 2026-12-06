import { randomBytes } from 'node:crypto';
import type { AppConfig } from '../../config/index.ts';
import type { Db } from '../../db/client.ts';
import { AppError } from '../../shared/errors.ts';
import { nowIsoShanghai } from '../../shared/time.ts';
import { getDummyPasswordHash, hashPassword, isValidPasswordHash, verifyPassword } from './crypto.ts';
import type { AuthRateLimiter } from './rate-limit.ts';
import {
  invalidAuth,
  isUniqueConstraintError,
  normalizeNickname,
  normalizePassword,
  normalizeUsername
} from './input.ts';
import {
  countAuthAccounts,
  createUserAndAccount,
  findAccountByUserId,
  findAccountByUsername,
  insertUserIfAbsent,
  linkAccountToExistingUser,
  pruneExpiredSessions,
  type AuthRole
} from './repository.ts';
import { createSessionRecord } from './session.ts';

export type { AuthRole };
export type AuthMethod = 'cookie' | 'bearer' | 'open';

export interface AuthUserView {
  readonly id: string;
  readonly username: string;
  readonly nickname: string;
  readonly role: AuthRole;
}

export interface AuthSessionView {
  readonly id: string;
  readonly userAgent: string;
  readonly ipAddress: string;
  readonly createdAt: string;
  readonly lastSeenAt: string;
  readonly expiresAt: string;
  readonly isCurrent: boolean;
}

export interface RequestAuthContext {
  readonly authenticated: boolean;
  readonly method: AuthMethod | null;
  readonly user: AuthUserView | null;
  readonly sessionId: string | null;
}

export interface RequestClientMeta {
  readonly userAgent: string;
  readonly ipAddress: string;
}

export interface SessionIssueResult {
  readonly user: AuthUserView;
  readonly sessionId: string;
  readonly token: string;
}

/** 启动期按环境变量幂等预置管理员登录账号（绑定到 demoUserId）。 */
export async function seedAdminAccount(db: Db, config: AppConfig): Promise<void> {
  const rawUsername = config.authAdminUsername;
  const rawHash = config.authAdminPasswordHash;
  const rawPassword = config.authAdminPassword;
  if (!rawUsername || (!rawHash && !rawPassword)) {
    return;
  }
  const username = normalizeUsername(rawUsername);
  let passwordHash: string;
  if (rawHash) {
    if (!isValidPasswordHash(rawHash)) {
      throw new Error('AUTH_ADMIN_PASSWORD_HASH 格式非法，须为 scrypt$N$r$p$salt$hash');
    }
    passwordHash = rawHash;
  } else {
    passwordHash = await hashPassword(normalizePassword(rawPassword));
  }

  if (findAccountByUserId(db, config.demoUserId) || findAccountByUsername(db, username)) {
    return;
  }
  const now = nowIsoShanghai();
  db.transaction(() => {
    insertUserIfAbsent(db, config.demoUserId, username, now);
    linkAccountToExistingUser(db, {
      userId: config.demoUserId,
      username,
      passwordHash,
      role: 'admin',
      now
    });
  })();
}

/** 自助注册新用户并自动签发首个持久化会话（系统首个账号为 admin，其余为 user）。 */
export async function registerAccount(
  db: Db,
  config: AppConfig,
  input: { readonly username?: unknown; readonly password?: unknown; readonly nickname?: unknown },
  meta: RequestClientMeta
): Promise<SessionIssueResult> {
  if (config.authAllowRegister === false) {
    throw new AppError('AUTH_REGISTRATION_DISABLED', 403, '当前已关闭自助注册，请联系管理员');
  }
  const username = normalizeUsername(input.username);
  const password = normalizePassword(input.password);
  const nickname = normalizeNickname(input.nickname, username);

  if (findAccountByUsername(db, username)) {
    throw new AppError('AUTH_USERNAME_TAKEN', 409, `用户名「${username}」已被占用`, {
      field: 'username'
    });
  }

  const passwordHash = await hashPassword(password);
  const userId = `u_${randomBytes(8).toString('hex')}`;
  const now = nowIsoShanghai();

  try {
    return db.transaction(() => {
      const role: AuthRole = countAuthAccounts(db) === 0 ? 'admin' : 'user';
      createUserAndAccount(db, {
        userId,
        username,
        nickname,
        passwordHash,
        role,
        now
      });
      const { sessionId, token } = createSessionRecord(db, config, userId, meta);
      return {
        user: { id: userId, username, nickname, role },
        sessionId,
        token
      };
    })();
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError('AUTH_USERNAME_TAKEN', 409, `用户名「${username}」已被占用`, {
        field: 'username'
      });
    }
    throw error;
  }
}

/** 校验用户名与密码并签发持久化会话（含失败滑窗限流与恒定时间哈希）。 */
export async function loginWithPassword(
  db: Db,
  config: AppConfig,
  rateLimiter: AuthRateLimiter,
  input: { readonly username?: unknown; readonly password?: unknown },
  meta: RequestClientMeta
): Promise<SessionIssueResult> {
  if (typeof input.username !== 'string' || input.username.trim() === '') {
    invalidAuth('请输入用户名', 'username');
  }
  if (typeof input.password !== 'string' || input.password.length === 0) {
    invalidAuth('请输入密码', 'password');
  }
  const username = input.username.trim();
  const limit = rateLimiter.beginAttempt(meta.ipAddress, username);
  if (!limit.allowed) {
    throw new AppError('AUTH_RATE_LIMITED', 429, `尝试过于频繁，请在 ${limit.retryAfterSec} 秒后重试`, {
      details: { retryAfterSec: limit.retryAfterSec }
    });
  }

  // 预占额度必须在所有退出路径释放；正常失败/成功落账后不再重复释放。
  let reservationSettled = false;
  try {
    const account = findAccountByUsername(db, username);
    const storedHash = account?.passwordHash ?? (await getDummyPasswordHash());
    const matched = await verifyPassword(input.password, storedHash);
    if (!account || account.disabled || !matched) {
      rateLimiter.recordFailure(meta.ipAddress, username);
      reservationSettled = true;
      throw new AppError('UNAUTHORIZED', 401, '用户名或密码错误');
    }

    rateLimiter.reset(meta.ipAddress, username);
    reservationSettled = true;
    const now = nowIsoShanghai();
    pruneExpiredSessions(db, now);
    const { sessionId, token } = createSessionRecord(db, config, account.userId, meta);
    return {
      user: {
        id: account.userId,
        username: account.username,
        nickname: account.nickname,
        role: account.role
      },
      sessionId,
      token
    };
  } catch (error) {
    if (!reservationSettled) {
      rateLimiter.cancelAttempt(meta.ipAddress, username);
    }
    throw error;
  }
}

/** 从请求头解析 Cookie 会话或兼容 Bearer Token。 */
export { authenticateRequest } from './session.ts';
