import type { Db } from '../../db/client.ts';
import { todayShanghai } from '../../shared/time.ts';
import { sumOpenLiabilityBalance } from './repository.ts';

/** 当前负债余额（契约 §2.16）。 */
export interface LiabilityBalanceResult {
  readonly totalCents: number;
  readonly loanCents: number;
  readonly borrowingCents: number;
  readonly openLoanCount: number;
  readonly openBorrowingCount: number;
  /** 余额口径的截止日期（服务端当天，不支持历史日期）。 */
  readonly asOf: string;
}

/**
 * 当前负债余额：贷款/借款到账金额减去已确认的本金还款。
 *
 * - 只统计 `entry_type='loan'` 且类别 `kind='liability'` 的已确认原单；
 * - 利息是普通支出，不计入本金；
 * - 已结清（剩余为 0）的记录不计入 `totalCents`，也不计入 `open*Count`；
 * - 自定义负债类别（`liability_type` 为空）只计入 `totalCents`，不计入 loan/borrowing 拆分；
 * - 用户隔离，`asOf` 固定为服务端当天。
 */
export function buildLiabilityBalance(
  db: Db,
  userId: string,
  today = todayShanghai()
): LiabilityBalanceResult {
  const row = sumOpenLiabilityBalance(db, userId);

  return {
    totalCents: row.total,
    loanCents: row.loan,
    borrowingCents: row.borrowing,
    openLoanCount: row.openLoans,
    openBorrowingCount: row.openBorrowings,
    asOf: today
  };
}
