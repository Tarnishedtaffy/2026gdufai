import { AppError } from '../../shared/errors.ts';
import type { BudgetInput, BudgetScope } from './types.ts';

const MONTH_RE = /^(\d{4})-(\d{2})$/;

/** 抛出查询参数错误，统一 422 与 field。 */
export function invalid(message: string, field: string): never {
  throw new AppError('INVALID_QUERY_PARAM', 422, message, { field });
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return days[month - 1] as number;
}

export interface ParsedMonth {
  readonly month: string;
  readonly start: string;
  readonly end: string;
}

/** 校验 YYYY-MM 并给出当月的 occurred_date 闭区间。 */
export function parseMonth(value: unknown): ParsedMonth {
  if (typeof value !== 'string') {
    invalid('month 必须是 YYYY-MM 字符串', 'month');
  }
  const match = MONTH_RE.exec(value);
  if (match === null) {
    invalid('month 必须是 YYYY-MM', 'month');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    invalid('month 的年份必须在 0001–9999 之间', 'month');
  }
  if (month < 1 || month > 12) {
    invalid('month 的月份必须在 01–12 之间', 'month');
  }
  const monthText = String(month).padStart(2, '0');
  const normalized = `${String(year).padStart(4, '0')}-${monthText}`;
  return {
    month: normalized,
    start: `${normalized}-01`,
    end: `${normalized}-${String(daysInMonth(year, month)).padStart(2, '0')}`
  };
}

export function parseScope(value: unknown): BudgetScope {
  if (value !== 'total' && value !== 'category') {
    invalid('scope 必须是 total / category', 'scope');
  }
  return value;
}

export function parseThresholds(value: unknown): number[] {
  if (value === undefined) {
    return [80, 100];
  }
  if (!Array.isArray(value)) {
    invalid('alertThresholds 必须是整数数组', 'alertThresholds');
  }
  const unique = new Set<number>();
  for (const item of value) {
    if (typeof item !== 'number' || !Number.isSafeInteger(item) || item < 1 || item > 200) {
      invalid('alertThresholds 的元素必须是 1–200 的整数', 'alertThresholds');
    }
    unique.add(item);
  }
  const thresholds = [...unique].sort((a, b) => a - b);
  if (thresholds.length > 5) {
    invalid('alertThresholds 去重后最多 5 个', 'alertThresholds');
  }
  return thresholds;
}

export function readStoredThresholds(raw: string): number[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [80, 100];
    }
    const thresholds = parsed.filter(
      (item): item is number => typeof item === 'number' && Number.isSafeInteger(item) && item >= 1 && item <= 200
    );
    return [...new Set(thresholds)].sort((a, b) => a - b);
  } catch {
    return [80, 100];
  }
}

export function parseBudgetInput(body: unknown): BudgetInput {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    invalid('请求体必须是对象', 'body');
  }
  const input = body as Record<string, unknown>;
  const month = parseMonth(input.month).month;
  const scope = parseScope(input.scope);

  let categoryId: number | null = null;
  if (scope === 'total') {
    if (input.categoryId !== null) {
      invalid('scope=total 时 categoryId 必须为 null', 'categoryId');
    }
  } else {
    if (
      typeof input.categoryId !== 'number' ||
      !Number.isSafeInteger(input.categoryId) ||
      input.categoryId <= 0
    ) {
      invalid('scope=category 时必须提供正整数 categoryId', 'categoryId');
    }
    categoryId = input.categoryId;
  }

  if (
    typeof input.amountCents !== 'number' ||
    !Number.isSafeInteger(input.amountCents) ||
    input.amountCents <= 0
  ) {
    invalid('amountCents 必须是正整数（分）', 'amountCents');
  }

  return {
    month,
    scope,
    categoryId,
    amountCents: input.amountCents,
    alertThresholds: parseThresholds(input.alertThresholds)
  };
}
