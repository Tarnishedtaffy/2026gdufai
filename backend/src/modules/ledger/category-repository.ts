import type { Db } from '../../db/client.ts';
import type { CategoryKind, Direction, LiabilityType } from './types.ts';

/** categories 表原始行。 */
export interface CategoryRow {
  id: number;
  name: string;
  kind: CategoryKind;
  direction: Direction;
  liability_type: LiabilityType | null;
  color: string;
  icon: string;
  keywords: string;
  sort_order: number;
  is_preset: number;
  is_active: number;
}

/** 用户修正规则原始行。 */
export interface UserRuleRow {
  id: number;
  user_id: string;
  pattern: string;
  hit_count: number;
}

/** 按 id 读取类别原始行。 */
export function findCategoryRow(db: Db, id: number): CategoryRow | null {
  const row = db
    .prepare(
      'SELECT id, name, kind, direction, liability_type, color, icon, keywords, sort_order, is_preset, is_active FROM categories WHERE id = ?'
    )
    .get(id) as CategoryRow | undefined;
  return row ?? null;
}

/** 按 kind 与名称查找同名类别 id，可排除自身。 */
export function findCategoryIdByName(
  db: Db,
  kind: CategoryKind,
  name: string,
  excludeId?: number
): number | null {
  const row = db
    .prepare('SELECT id FROM categories WHERE kind = ? AND name = ? AND id <> ?')
    .get(kind, name, excludeId ?? -1) as { id: number } | undefined;
  return row?.id ?? null;
}

/** 插入自定义类别，返回自增 id。 */
export function insertCategoryRow(
  db: Db,
  input: {
    readonly name: string;
    readonly kind: CategoryKind;
    readonly direction: Direction;
    readonly liabilityType: LiabilityType | null;
    readonly keywords: readonly string[];
    readonly color: string;
    readonly icon: string;
    readonly sortOrder: number;
    readonly createdAt: string;
  }
): number {
  const result = db
    .prepare(
      `INSERT INTO categories
         (name, kind, direction, liability_type, keywords, color, icon,
          sort_order, is_preset, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)`
    )
    .run(
      input.name,
      input.kind,
      input.direction,
      input.liabilityType,
      JSON.stringify(input.keywords),
      input.color,
      input.icon,
      input.sortOrder,
      input.createdAt
    );
  return Number(result.lastInsertRowid);
}

/** 更新类别可编辑字段。 */
export function updateCategoryRow(
  db: Db,
  id: number,
  input: {
    readonly name: string;
    readonly direction: Direction;
    readonly liabilityType: LiabilityType | null;
    readonly color: string;
    readonly icon: string;
    readonly keywords: readonly string[];
    readonly sortOrder: number;
    readonly isActive: boolean;
  }
): void {
  db.prepare(
    `UPDATE categories SET name = ?, direction = ?, liability_type = ?, color = ?, icon = ?,
       keywords = ?, sort_order = ?, is_active = ?
      WHERE id = ?`
  ).run(
    input.name,
    input.direction,
    input.liabilityType,
    input.color,
    input.icon,
    JSON.stringify(input.keywords),
    input.sortOrder,
    input.isActive ? 1 : 0,
    id
  );
}

/** 统计类别被账单、预算与用户规则引用的次数。 */
export function countCategoryReferences(
  db: Db,
  id: number
): { transactions: number; budgets: number; rules: number } {
  const count = (sql: string): number => (db.prepare(sql).get(id) as { total: number }).total;
  return {
    transactions: count('SELECT COUNT(*) AS total FROM transactions WHERE category_id = ?'),
    budgets: count('SELECT COUNT(*) AS total FROM budgets WHERE category_id = ?'),
    rules: count('SELECT COUNT(*) AS total FROM user_category_rules WHERE category_id = ?')
  };
}

/** 删除某类别下的用户修正规则。 */
export function deleteCategoryRules(db: Db, id: number): void {
  db.prepare('DELETE FROM user_category_rules WHERE category_id = ?').run(id);
}

/** 删除类别本身。 */
export function deleteCategoryRow(db: Db, id: number): void {
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
}

/** 统计方向与目标类别不一致的账单数，可限定用户。 */
export function countDirectionMismatch(
  db: Db,
  categoryId: number,
  direction: Direction,
  userId?: string
): number {
  const row = (
    userId
      ? db
          .prepare(
            'SELECT COUNT(*) AS total FROM transactions WHERE category_id = ? AND direction <> ? AND user_id = ?'
          )
          .get(categoryId, direction, userId)
      : db
          .prepare('SELECT COUNT(*) AS total FROM transactions WHERE category_id = ? AND direction <> ?')
          .get(categoryId, direction)
  ) as { total: number };
  return row.total;
}

/** 查找源类别与目标类别在同月份的预算冲突，可限定用户。 */
export function findBudgetConflict(
  db: Db,
  sourceId: number,
  targetId: number,
  userId?: string
): { sourceBudgetId: number; targetBudgetId: number; month: string } | null {
  const row = (
    userId
      ? db
          .prepare(
            `SELECT s.id AS sourceBudgetId, t.id AS targetBudgetId, s.month
               FROM budgets s
               JOIN budgets t ON t.user_id = s.user_id AND t.month = s.month AND t.category_id = ?
              WHERE s.category_id = ? AND s.user_id = ?
              LIMIT 1`
          )
          .get(targetId, sourceId, userId)
      : db
          .prepare(
            `SELECT s.id AS sourceBudgetId, t.id AS targetBudgetId, s.month
               FROM budgets s
               JOIN budgets t ON t.user_id = s.user_id AND t.month = s.month AND t.category_id = ?
              WHERE s.category_id = ?
              LIMIT 1`
          )
          .get(targetId, sourceId)
  ) as { sourceBudgetId: number; targetBudgetId: number; month: string } | undefined;
  return row ?? null;
}

/** 把账单迁移到目标类别，返回受影响行数。 */
export function moveTransactionsToCategory(
  db: Db,
  sourceId: number,
  targetId: number,
  userId?: string
): number {
  return (
    userId
      ? db
          .prepare('UPDATE transactions SET category_id = ? WHERE category_id = ? AND user_id = ?')
          .run(targetId, sourceId, userId)
      : db.prepare('UPDATE transactions SET category_id = ? WHERE category_id = ?').run(targetId, sourceId)
  ).changes;
}

/** 把预算迁移到目标类别，返回受影响行数。 */
export function moveBudgetsToCategory(
  db: Db,
  sourceId: number,
  targetId: number,
  userId?: string
): number {
  return (
    userId
      ? db
          .prepare('UPDATE budgets SET category_id = ? WHERE category_id = ? AND user_id = ?')
          .run(targetId, sourceId, userId)
      : db.prepare('UPDATE budgets SET category_id = ? WHERE category_id = ?').run(targetId, sourceId)
  ).changes;
}

/** 读取某类别下的用户修正规则，可限定用户。 */
export function listCategoryRules(db: Db, categoryId: number, userId?: string): UserRuleRow[] {
  return (
    userId
      ? db
          .prepare(
            'SELECT id, user_id, pattern, hit_count FROM user_category_rules WHERE category_id = ? AND user_id = ?'
          )
          .all(categoryId, userId)
      : db
          .prepare('SELECT id, user_id, pattern, hit_count FROM user_category_rules WHERE category_id = ?')
          .all(categoryId)
  ) as UserRuleRow[];
}

/** 查找同一用户下相同 pattern 的其他规则 id。 */
export function findRuleByPattern(
  db: Db,
  userId: string,
  pattern: string,
  excludeId: number
): number | null {
  const row = db
    .prepare('SELECT id FROM user_category_rules WHERE user_id = ? AND pattern = ? AND id <> ?')
    .get(userId, pattern, excludeId) as { id: number } | undefined;
  return row?.id ?? null;
}

/** 把规则改挂到目标类别。 */
export function updateRuleCategory(db: Db, ruleId: number, targetId: number): void {
  db.prepare('UPDATE user_category_rules SET category_id = ? WHERE id = ?').run(targetId, ruleId);
}

/** 把被合并规则的命中次数累加到保留规则上。 */
export function addRuleHitCount(db: Db, ruleId: number, hitCount: number): void {
  db.prepare('UPDATE user_category_rules SET hit_count = hit_count + ? WHERE id = ?').run(hitCount, ruleId);
}

/** 删除被合并的重复规则。 */
export function deleteRule(db: Db, ruleId: number): void {
  db.prepare('DELETE FROM user_category_rules WHERE id = ?').run(ruleId);
}

/** 按名称读取启用中的类别，用于 PATCH 校验。 */
export function findActiveCategory(
  db: Db,
  id: number
): { id: number; kind: CategoryKind; direction: Direction } | null {
  const row = db
    .prepare('SELECT id, kind, direction FROM categories WHERE id = ? AND is_active = 1')
    .get(id) as { id: number; kind: CategoryKind; direction: Direction } | undefined;
  return row ?? null;
}
