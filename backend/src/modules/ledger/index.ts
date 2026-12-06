/**
 * M2 账本模块对外出口。
 * 其他模块只能通过本文件引用 ledger 的公共能力，不直接依赖内部实现文件。
 */
export { registerLedgerRoutes } from './routes.ts';
export { listCategoryItems } from './repository.ts';
export { buildRecordingProgress, buildStats } from './stats.ts';
export type { StatsDimension, StatsDirection, StatsOrder, StatsQuery } from './stats.ts';
export { listTransactions } from './transactions.ts';
export type { TransactionListQuery } from './transactions.ts';
