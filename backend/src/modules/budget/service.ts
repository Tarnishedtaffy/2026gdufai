import type { Db } from '../../db/client.ts';
import { AppError, categoryNotFound } from '../../shared/errors.ts';
import { nowIsoShanghai, toShanghaiDate } from '../../shared/time.ts';
import {
  deleteAlertsNotIn,
  deleteBudget,
  findBudgetByKey,
  findBudgetById,
  findBudgetCategory,
  insertAlertIfAbsent,
  insertBudget,
  listBudgetRows,
  listBudgetsForRecalc,
  listBudgetsForRecalcMany,
  listMonthsForCategory,
  listMonthsForTransactionIds,
  sumSpentCents,
  updateBudget,
  type BudgetJoinedRow,
  type BudgetRow
} from './repository.ts';
import type { BudgetCategory, BudgetLevel, BudgetView } from './types.ts';
import { invalid, parseBudgetInput, parseMonth, readStoredThresholds, type ParsedMonth } from './parse.ts';

function assertCategory(db: Db, categoryId: number | null): BudgetCategory | null {
  if (categoryId === null) {
    return null;
  }
  const category = findBudgetCategory(db, categoryId);
  if (category === null) {
    throw categoryNotFound(categoryId);
  }
  if (category.kind !== 'expense') {
    invalid('预算只支持支出类别', 'categoryId');
  }
  return { id: category.id, name: category.name };
}

function resolveLevel(spentCents: number, amountCents: number): BudgetLevel {
  if (spentCents * 100 >= amountCents * 100) {
    return 'over';
  }
  if (spentCents * 100 >= amountCents * 80) {
    return 'near';
  }
  return 'normal';
}

function toView(
  db: Db,
  userId: string,
  row: BudgetRow,
  start: string,
  end: string,
  category: BudgetCategory | null
): BudgetView {
  const spentCents = sumSpentCents(db, userId, start, end, row.category_id);
  return {
    id: row.id,
    scope: row.scope,
    category,
    amountCents: row.amount_cents,
    spentCents,
    remainingCents: row.amount_cents - spentCents,
    // usageRatio 是展示用的 3 位小数；level 始终按精确分判断，前端进度需基于 spentCents/amountCents。
    usageRatio: Number((spentCents / row.amount_cents).toFixed(3)),
    level: resolveLevel(spentCents, row.amount_cents),
    alertThresholds: readStoredThresholds(row.alert_thresholds)
  };
}

function triggerAlerts(
  db: Db,
  budgetId: number,
  amountCents: number,
  spentCents: number,
  thresholds: readonly number[],
  now: string,
  emailEnabled: boolean
): void {
  for (const threshold of thresholds) {
    if (spentCents * 100 >= amountCents * threshold) {
      insertAlertIfAbsent(db, budgetId, threshold, amountCents, spentCents, now, emailEnabled);
    }
  }
}

/** 查询某月预算执行情况；空月份返回空数组。 */
export function listBudgets(db: Db, userId: string, monthValue: unknown): BudgetView[] {
  const { month, start, end } = parseMonth(monthValue);
  const rows = listBudgetRows(db, userId, month);
  return rows.map((row: BudgetJoinedRow) => {
    const category =
      row.category_id === null || row.category_name === null
        ? null
        : { id: row.category_id, name: row.category_name };
    return toView(db, userId, row, start, end, category);
  });
}

/**
 * 新增或幂等覆盖预算，并在同一事务内维护阈值告警。
 * 保留已存在的旧告警，只删除被移出 alertThresholds 的阈值。
 */
export function upsertBudget(db: Db, userId: string, body: unknown, emailEnabled: boolean): BudgetView {
  const input = parseBudgetInput(body);
  const category = assertCategory(db, input.categoryId);
  const { start, end } = parseMonth(input.month);
  const now = nowIsoShanghai();

  const write = db.transaction(() => {
    const existing = findBudgetByKey(db, userId, input.month, input.scope, input.categoryId);
    let budgetId: number;
    if (existing === null) {
      budgetId = insertBudget(
        db,
        userId,
        input.month,
        input.scope,
        input.categoryId,
        input.amountCents,
        input.alertThresholds,
        now
      );
    } else {
      budgetId = existing.id;
      updateBudget(db, budgetId, input.amountCents, input.alertThresholds, now);
    }

    deleteAlertsNotIn(db, budgetId, input.alertThresholds);
    const spentCents = sumSpentCents(db, userId, start, end, input.categoryId);
    triggerAlerts(db, budgetId, input.amountCents, spentCents, input.alertThresholds, now, emailEnabled);
    return budgetId;
  });

  const budgetId = write();
  const row = findBudgetById(db, userId, budgetId) as BudgetRow;
  return toView(db, userId, row, start, end, category);
}

/** 删除预算；不存在返回 404 BUDGET_NOT_FOUND。 */
export function removeBudget(db: Db, userId: string, idValue: unknown): void {
  if (typeof idValue !== 'string' || !/^\d+$/.test(idValue)) {
    invalid('预算 id 必须是正整数', 'id');
  }
  const id = Number(idValue);
  if (!Number.isSafeInteger(id) || id <= 0) {
    invalid('预算 id 必须是正整数', 'id');
  }
  if (deleteBudget(db, userId, id) === 0) {
    throw new AppError('BUDGET_NOT_FOUND', 404, `预算 ${id} 不存在`, { field: 'id' });
  }
}

/**
 * 账单新增/修改/作废后重算受影响预算的告警。
 * 只补写新触发的告警，不回收已触发记录；由 M2 在写事务内或提交后调用。
 */
export function recalcBudgetForTransaction(
  db: Db,
  userId: string,
  occurredDate: string,
  categoryId: number | null,
  emailEnabled: boolean
): void {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(occurredDate);
  if (match === null) {
    return;
  }
  const month = `${match[1]}-${match[2]}`;
  let range: ParsedMonth;
  try {
    range = parseMonth(month);
  } catch {
    return;
  }
  const rows = listBudgetsForRecalc(db, userId, month, categoryId);
  const now = nowIsoShanghai();
  for (const row of rows) {
    const spentCents = sumSpentCents(db, userId, range.start, range.end, row.category_id);
    triggerAlerts(db, row.id, row.amount_cents, spentCents, readStoredThresholds(row.alert_thresholds), now, emailEnabled);
  }
}

/** 批量导入后按受影响月份与类别集合重算一次，避免逐条查询。 */
export function recalcBudgetsForMonth(
  db: Db,
  userId: string,
  monthValue: unknown,
  categoryIds: readonly number[],
  emailEnabled: boolean
): void {
  const range = parseMonth(monthValue);
  const rows = listBudgetsForRecalcMany(db, userId, range.month, categoryIds);
  const now = nowIsoShanghai();
  for (const row of rows) {
    const spentCents = sumSpentCents(db, userId, range.start, range.end, row.category_id);
    triggerAlerts(db, row.id, row.amount_cents, spentCents, readStoredThresholds(row.alert_thresholds), now, emailEnabled);
  }
}

/**
 * 重算某月全部预算的告警。
 * 用于批量导入：一条批次可能同时产生普通账单、退款/还款和利息记录，
 * 仅凭 RecordResult 无法完整枚举所有受影响类别，按整月重算更稳妥。
 */
export function recalcBudgetsForMonthAll(db: Db, userId: string, monthValue: unknown, emailEnabled: boolean): void {
  const { month } = parseMonth(monthValue);
  const rows = listBudgetRows(db, userId, month);
  if (rows.length === 0) {
    return;
  }
  const categoryIds = [
    ...new Set(rows.map((row) => row.category_id).filter((id): id is number => id !== null))
  ];
  recalcBudgetsForMonth(db, userId, month, categoryIds, emailEnabled);
}

/** 导入结果中参与预算重算的最小字段集。 */
export interface BudgetRecalcSource {
  readonly status: string;
  readonly occurredAt: string | null;
  readonly matchedTransactionId: string | null;
}

/**
 * 计算一次导入需要重算告警的月份。
 * 除本批确认账单自身月份，还要覆盖退款/还款匹配到的原账单月份：
 * 跨月退款会作废或调整早期月份的原单，原月份预算告警必须一并重算。
 */
export function collectBudgetRecalcMonths(
  db: Db,
  userId: string,
  results: readonly BudgetRecalcSource[]
): string[] {
  const months = new Set<string>();
  const matchedIds = new Set<string>();
  for (const result of results) {
    if (result.status !== 'confirmed' || result.occurredAt === null) {
      continue;
    }
    months.add(toShanghaiDate(result.occurredAt).slice(0, 7));
    if (result.matchedTransactionId !== null) {
      matchedIds.add(result.matchedTransactionId);
    }
  }
  if (matchedIds.size > 0) {
    for (const month of listMonthsForTransactionIds(db, userId, [...matchedIds])) {
      months.add(month);
    }
  }
  return [...months].sort();
}

/** 类别迁移后按目标类别涉及的月份重算告警。 */
export function recalcBudgetsForCategory(db: Db, userId: string, categoryId: number, emailEnabled: boolean): void {
  for (const month of listMonthsForCategory(db, userId, categoryId)) {
    recalcBudgetsForMonthAll(db, userId, month, emailEnabled);
  }
}
