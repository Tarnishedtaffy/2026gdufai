import type { Db } from '../../db/client.ts';
import { AppError, categoryNotFound } from '../../shared/errors.ts';
import { nowIsoShanghai } from '../../shared/time.ts';
import {
  assertLiabilityCombination,
  invalid,
  normalizeColor,
  normalizeDirection,
  normalizeIcon,
  normalizeKeywords,
  normalizeKind,
  normalizeLiabilityType,
  normalizeName
} from './category-input.ts';
import {
  addRuleHitCount,
  countCategoryReferences,
  countDirectionMismatch,
  deleteCategoryRow,
  deleteCategoryRules,
  deleteRule,
  findBudgetConflict,
  findCategoryIdByName,
  findCategoryRow,
  findRuleByPattern,
  insertCategoryRow,
  listCategoryRules,
  moveBudgetsToCategory,
  moveTransactionsToCategory,
  updateCategoryRow,
  updateRuleCategory,
  type CategoryRow
} from './category-repository.ts';
import type { CategoryKind, Direction, LiabilityType } from './types.ts';

export interface CategoryRecord {
  readonly id: number;
  readonly name: string;
  readonly kind: CategoryKind;
  readonly direction: Direction;
  readonly liabilityType: LiabilityType | null;
  readonly color: string;
  readonly icon: string;
  readonly keywords: string[];
  readonly sortOrder: number;
  readonly isPreset: boolean;
  readonly isActive: boolean;
}

function toRecord(row: CategoryRow): CategoryRecord {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    direction: row.direction,
    liabilityType: row.liability_type,
    color: row.color,
    icon: row.icon,
    keywords: JSON.parse(row.keywords) as string[],
    sortOrder: row.sort_order,
    isPreset: row.is_preset === 1,
    isActive: row.is_active === 1
  };
}

export function findCategory(db: Db, id: number): CategoryRecord | null {
  const row = findCategoryRow(db, id);
  return row === null ? null : toRecord(row);
}

function assertName(db: Db, kind: CategoryKind, name: string, excludeId?: number): void {
  const existingId = findCategoryIdByName(db, kind, name, excludeId);
  if (existingId !== null) {
    throw new AppError('CATEGORY_NAME_TAKEN', 409, `类别名「${name}」已存在`, {
      field: 'name',
      details: { categoryId: existingId }
    });
  }
}

export interface CreateCategoryInput {
  readonly name?: unknown;
  readonly kind?: unknown;
  readonly direction?: unknown;
  readonly liabilityType?: unknown;
  readonly color?: unknown;
  readonly icon?: unknown;
  readonly keywords?: unknown;
  readonly sortOrder?: unknown;
}

export function createCategory(db: Db, input: CreateCategoryInput): CategoryRecord {
  const name = normalizeName(input.name);
  const kind = normalizeKind(input.kind);
  const direction = normalizeDirection(input.direction, kind);
  const liabilityType = normalizeLiabilityType(input.liabilityType, kind);
  assertLiabilityCombination(kind, direction, liabilityType);
  const color = input.color === undefined ? '#6B7280' : normalizeColor(input.color);
  const icon = input.icon === undefined ? '' : normalizeIcon(input.icon);
  const keywords = input.keywords === undefined ? [] : normalizeKeywords(input.keywords);
  const sortOrder =
    input.sortOrder === undefined
      ? 100
      : Number.isInteger(input.sortOrder)
        ? Number(input.sortOrder)
        : invalid('sortOrder 必须是整数', 'sortOrder');

  assertName(db, kind, name);
  const id = insertCategoryRow(db, {
    name,
    kind,
    direction,
    liabilityType,
    keywords,
    color,
    icon,
    sortOrder,
    createdAt: nowIsoShanghai()
  });

  return findCategory(db, id) as CategoryRecord;
}

export interface UpdateCategoryInput {
  readonly name?: unknown;
  readonly kind?: unknown;
  readonly direction?: unknown;
  readonly liabilityType?: unknown;
  readonly color?: unknown;
  readonly icon?: unknown;
  readonly keywords?: unknown;
  readonly sortOrder?: unknown;
  readonly isActive?: unknown;
}

export function updateCategory(db: Db, id: number, input: UpdateCategoryInput): CategoryRecord {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    invalid('请求体必须是包含可更新字段的对象', 'body');
  }
  const keys = Object.keys(input);
  if (keys.length === 0) {
    invalid('至少需要提供一个可更新字段', 'body');
  }
  const unknown = keys.filter(
    (key) =>
      !['name', 'kind', 'direction', 'liabilityType', 'color', 'icon', 'keywords', 'sortOrder', 'isActive'].includes(
        key
      )
  );
  if (unknown.length > 0) {
    invalid(`不支持的字段: ${unknown.join(', ')}`, 'body');
  }
  const current = findCategory(db, id);
  if (current === null) {
    throw categoryNotFound(id);
  }
  if (input.kind !== undefined) {
    invalid('kind 创建后不可变', 'kind');
  }
  if (
    current.isPreset &&
    (input.name !== undefined ||
      input.color !== undefined ||
      input.icon !== undefined ||
      input.keywords !== undefined ||
      input.sortOrder !== undefined ||
      input.direction !== undefined ||
      input.liabilityType !== undefined)
  ) {
    throw new AppError('CATEGORY_PRESET_PROTECTED', 403, '预设类别只能停用，不能修改其他字段', {
      field: 'categoryId'
    });
  }

  const name = input.name === undefined ? current.name : normalizeName(input.name);
  const direction =
    input.direction === undefined
      ? current.direction
      : normalizeDirection(input.direction, current.kind);
  const liabilityType =
    input.liabilityType === undefined
      ? current.liabilityType
      : normalizeLiabilityType(input.liabilityType, current.kind);
  assertLiabilityCombination(current.kind, direction, liabilityType);
  const color = input.color === undefined ? current.color : normalizeColor(input.color);
  const icon = input.icon === undefined ? current.icon : normalizeIcon(input.icon);
  const keywords = input.keywords === undefined ? current.keywords : normalizeKeywords(input.keywords);
  const sortOrder =
    input.sortOrder === undefined
      ? current.sortOrder
      : Number.isInteger(input.sortOrder)
        ? Number(input.sortOrder)
        : invalid('sortOrder 必须是整数', 'sortOrder');
  const isActive =
    input.isActive === undefined
      ? current.isActive
      : typeof input.isActive === 'boolean'
        ? input.isActive
        : invalid('isActive 必须是布尔值', 'isActive');

  assertName(db, current.kind, name, id);
  updateCategoryRow(db, id, {
    name,
    direction,
    liabilityType,
    color,
    icon,
    keywords,
    sortOrder,
    isActive
  });

  return findCategory(db, id) as CategoryRecord;
}

export interface CategoryCounts {
  readonly transactions: number;
  readonly budgets: number;
  readonly rules: number;
}

function countReferenced(db: Db, id: number): CategoryCounts {
  return countCategoryReferences(db, id);
}

export function deleteCategory(db: Db, id: number): void {
  const current = findCategory(db, id);
  if (current === null) {
    throw categoryNotFound(id);
  }
  if (current.isPreset) {
    throw new AppError('CATEGORY_PRESET_PROTECTED', 403, '预设类别只能停用，不能删除', {
      field: 'categoryId'
    });
  }
  db.transaction(() => {
    const counts = countReferenced(db, id);
    if (counts.transactions > 0 || counts.budgets > 0 || counts.rules > 0) {
      throw new AppError('CATEGORY_IN_USE', 409, '该类别仍有引用，不能删除', {
        field: 'categoryId',
        details: { counts }
      });
    }
    deleteCategoryRules(db, id);
    deleteCategoryRow(db, id);
  })();
}

export interface ReassignResult {
  readonly targetCategoryId: number;
  readonly movedTransactions: number;
  readonly movedBudgets: number;
  readonly movedRules: number;
}

export function reassignCategory(
  db: Db,
  sourceId: number,
  targetId: number,
  userId?: string
): ReassignResult {
  return db.transaction(() => {
    const source = findCategory(db, sourceId);
    if (source === null) {
      throw categoryNotFound(sourceId);
    }
    if (source.isPreset) {
      throw new AppError('CATEGORY_PRESET_PROTECTED', 403, '预设类别不能被迁移', {
        field: 'categoryId'
      });
    }
    const target = findCategory(db, targetId);
    if (target === null) {
      throw new AppError('CATEGORY_NOT_FOUND', 404, `类别 ${targetId} 不存在`, {
        field: 'targetCategoryId'
      });
    }
    if (!target.isActive) {
      invalid('目标类别已停用', 'targetCategoryId');
    }
    if (source.id === target.id) {
      return { targetCategoryId: target.id, movedTransactions: 0, movedBudgets: 0, movedRules: 0 };
    }

    if (countDirectionMismatch(db, source.id, target.direction, userId) > 0) {
      throw new AppError('CATEGORY_KIND_MISMATCH', 409, '目标类别方向与已有账单不一致', {
        field: 'targetCategoryId'
      });
    }

    const conflict = findBudgetConflict(db, source.id, target.id, userId);
    if (conflict !== null) {
      throw new AppError('BUDGET_CONFLICT', 409, '目标类别在同一月份已有预算', {
        field: 'targetCategoryId',
        details: {
          sourceBudgetId: conflict.sourceBudgetId,
          targetBudgetId: conflict.targetBudgetId,
          month: conflict.month
        }
      });
    }

    const movedTransactions = moveTransactionsToCategory(db, source.id, target.id, userId);
    const movedBudgets = moveBudgetsToCategory(db, source.id, target.id, userId);
    const rules = listCategoryRules(db, source.id, userId);
    for (const rule of rules) {
      const existingRuleId = findRuleByPattern(db, rule.user_id, rule.pattern, rule.id);
      if (existingRuleId === null) {
        updateRuleCategory(db, rule.id, target.id);
      } else {
        addRuleHitCount(db, existingRuleId, rule.hit_count);
        deleteRule(db, rule.id);
      }
    }

    return {
      targetCategoryId: target.id,
      movedTransactions,
      movedBudgets,
      movedRules: rules.length
    };
  })();
}
