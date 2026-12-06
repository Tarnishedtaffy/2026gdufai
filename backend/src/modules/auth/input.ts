import { AppError } from '../../shared/errors.ts';

const USERNAME_PATTERN = /^[a-zA-Z0-9_-]{3,32}$/;

export function invalidAuth(message: string, field?: string): never {
  throw new AppError('INVALID_AUTH_INPUT', 422, message, { field });
}

export function normalizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') {
    invalidAuth('用户名必须是字符串', 'username');
  }
  const trimmed = raw.trim();
  if (!USERNAME_PATTERN.test(trimmed)) {
    invalidAuth('用户名须为 3–32 位字母、数字、下划线或短横线', 'username');
  }
  return trimmed;
}

export function normalizePassword(raw: unknown): string {
  if (typeof raw !== 'string') {
    invalidAuth('密码必须是字符串', 'password');
  }
  if (raw.length < 8 || raw.length > 128) {
    invalidAuth('密码长度须在 8–128 位之间', 'password');
  }
  if (/\s/.test(raw)) {
    invalidAuth('密码不能包含空白字符', 'password');
  }
  if (!/[a-zA-Z]/.test(raw) || !/\d/.test(raw)) {
    invalidAuth('密码须同时包含英文字母和数字', 'password');
  }
  return raw;
}

export function normalizeNickname(raw: unknown, fallback: string): string {
  if (raw === undefined || raw === null) {
    return fallback;
  }
  if (typeof raw !== 'string') {
    invalidAuth('昵称必须是字符串', 'nickname');
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return fallback;
  }
  const codepoints = [...trimmed];
  if (codepoints.length > 24) {
    invalidAuth('昵称长度不能超过 24 个字符', 'nickname');
  }
  return trimmed;
}

export function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE'
  );
}
