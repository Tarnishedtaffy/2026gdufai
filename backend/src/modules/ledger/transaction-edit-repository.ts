import type { Db } from '../../db/client.ts';

/** 账单编辑需要读取的原始字段。 */
export interface EditRow {
  id: string;
  direction: 'expense' | 'income';
  amount_cents: number;
  merchant: string | null;
  occurred_at: string;
  category_id: number | null;
  status: string;
  entry_type: string;
  matched_transaction_id: string | null;
}

/** PATCH 后回显所需的联表行。 */
export interface PatchedTransactionRow {
  id: string;
  direction: 'expense' | 'income';
  amount_cents: number;
  merchant: string | null;
  occurred_at: string;
  status: string;
  category_id: number | null;
  category_name: string | null;
  category_kind: 'expense' | 'income' | 'liability' | null;
}

/** 按 id 与用户读取账单原始行。 */
export function findTransactionForEdit(db: Db, id: string, userId: string): EditRow | null {
  const row = db
    .prepare(
      `SELECT t.id, t.direction, t.amount_cents, t.merchant, t.occurred_at, t.category_id,
              t.status, t.entry_type, t.matched_transaction_id
         FROM transactions t WHERE t.id = ? AND t.user_id = ?`
    )
    .get(id, userId) as EditRow | undefined;
  return row ?? null;
}

/** 负债原单是否已有已确认的本金还款。 */
export function hasConfirmedRepayment(db: Db, transactionId: string): boolean {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS count FROM transactions
        WHERE matched_transaction_id = ? AND entry_type = 'repayment' AND status = 'confirmed'`
    )
    .get(transactionId) as { count: number };
  return row.count > 0;
}

/** 读取启用中的类别方向信息，供 PATCH 校验。 */
export function findEditableCategory(
  db: Db,
  id: number
): { id: number; kind: 'expense' | 'income' | 'liability'; direction: 'expense' | 'income' } | null {
  const row = db
    .prepare('SELECT id, kind, direction FROM categories WHERE id = ? AND is_active = 1')
    .get(id) as
    | { id: number; kind: 'expense' | 'income' | 'liability'; direction: 'expense' | 'income' }
    | undefined;
  return row ?? null;
}

/** 执行账单字段更新；assignments 只由内部字段名组成，值全部参数化。 */
export function applyTransactionPatch(
  db: Db,
  assignments: readonly string[],
  values: ReadonlyArray<string | number | null>
): void {
  db.prepare(`UPDATE transactions SET ${assignments.join(', ')} WHERE id = ? AND user_id = ?`).run(...values);
}

/** 记录或累加用户修正规则。 */
export function upsertUserCategoryRule(
  db: Db,
  userId: string,
  merchant: string,
  categoryId: number,
  now: string
): void {
  db.prepare(
    `INSERT INTO user_category_rules (user_id, pattern, category_id, hit_count, last_used_at)
     VALUES (?, ?, ?, 1, ?)
     ON CONFLICT(user_id, pattern) DO UPDATE SET
       category_id = excluded.category_id,
       hit_count = hit_count + 1,
       last_used_at = excluded.last_used_at`
  ).run(userId, merchant, categoryId, now);
}

/** 读取 PATCH 后回显行。 */
export function findPatchedTransactionRow(db: Db, id: string): PatchedTransactionRow | null {
  const row = db
    .prepare(
      `SELECT t.id, t.direction, t.amount_cents, t.merchant, t.occurred_at, t.status,
              c.id AS category_id, c.name AS category_name, c.kind AS category_kind
         FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.id = ?`
    )
    .get(id) as PatchedTransactionRow | undefined;
  return row ?? null;
}

/** 软作废账单（仅更新状态与时间）。 */
export function markTransactionVoid(db: Db, id: string, userId: string, updatedAt: string): void {
  db.prepare("UPDATE transactions SET status = 'void', updated_at = ? WHERE id = ? AND user_id = ?").run(
    updatedAt,
    id,
    userId
  );
}
