import { AppError } from '../../shared/errors.ts';
import type { CategoryKind, Direction, LiabilityType } from './types.ts';

export function invalid(message: string, field: string): never {
  throw new AppError('INVALID_QUERY_PARAM', 422, message, { field });
}

export function normalizeName(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    invalid('name 必须是非空字符串', 'name');
  }
  return value.trim();
}

export function normalizeColor(value: unknown): string {
  if (typeof value !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(value)) {
    invalid('color 必须是 #RRGGBB', 'color');
  }
  return value;
}

export function normalizeKeywords(value: unknown): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || item.trim() === '')) {
    invalid('keywords 必须是非空字符串数组', 'keywords');
  }
  return value.map((item) => (item as string).trim());
}

export function normalizeKind(value: unknown): CategoryKind {
  if (value !== 'expense' && value !== 'income' && value !== 'liability') {
    invalid('kind 必须是 expense / income / liability', 'kind');
  }
  return value;
}

export function normalizeDirection(value: unknown, kind: CategoryKind): Direction {
  if (value === undefined) {
    if (kind === 'liability') {
      invalid('kind=liability 时必须提供 direction', 'direction');
    }
    return kind;
  }
  if (value !== 'expense' && value !== 'income') {
    invalid('direction 必须是 expense / income', 'direction');
  }
  if (kind !== 'liability' && value !== kind) {
    invalid('expense / income 类别的 direction 必须与 kind 一致', 'direction');
  }
  return value;
}

export function normalizeLiabilityType(value: unknown, kind: CategoryKind): LiabilityType | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (kind !== 'liability') {
    invalid('只有 liability 类别可以设置 liabilityType', 'liabilityType');
  }
  if (value !== 'loan' && value !== 'borrowing') {
    invalid('liabilityType 必须是 loan / borrowing', 'liabilityType');
  }
  return value;
}

/**
 * liability 类别的 direction 与 liabilityType 必须一致：
 * loan / borrowing 只表示资金流入，direction=expense 的本金还款不带类型。
 */
export function assertLiabilityCombination(
  kind: CategoryKind,
  direction: Direction,
  liabilityType: LiabilityType | null
): void {
  if (kind !== 'liability' || liabilityType === null) {
    return;
  }
  if (direction !== 'income') {
    invalid('liabilityType=loan/borrowing 仅适用于 direction=income 的负债类别', 'liabilityType');
  }
}

export function normalizeIcon(value: unknown): string {
  if (typeof value !== 'string') {
    invalid('icon 必须是字符串', 'icon');
  }
  return value;
}
