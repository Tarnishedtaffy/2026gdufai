import Database from 'better-sqlite3';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { openDatabase } from '../../src/db/client.ts';

const migrationsDir = fileURLToPath(new URL('../../src/db/migrations/', import.meta.url));

const dirs: string[] = [];
afterAll(() => {
  for (const dir of dirs) {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    } catch {
      // Windows 上 SQLite 句柄释放可能略滞后，测试结束后允许残留临时目录。
    }
  }
});

describe('迁移 008：负债类别', () => {
  it('旧库含未匹配还款时升级到 17，外键完整且版本推进', () => {
    const dir = mkdtempSync(join(tmpdir(), 'm2-migration-liability-'));
    dirs.push(dir);
    const path = join(dir, 'legacy.db');

    const raw = new Database(path);
    for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
      const version = Number(file.slice(0, 3));
      if (version > 7) continue;
      raw.exec(readFileSync(join(migrationsDir, file), 'utf8'));
      raw.pragma(`user_version = ${version}`);
    }

    raw.prepare("INSERT INTO users (id, nickname, created_at) VALUES ('u_001', 'u_001', '2026-11-01T00:00:00+08:00')").run();
    raw.prepare(
      `INSERT INTO categories (id, name, kind, keywords, color, icon, sort_order, is_preset, is_active, created_at)
       VALUES (12, '贷款', 'income', '[]', '#000000', '🏦', 12, 1, 1, '2026-11-01T00:00:00+08:00')`
    ).run();
    const insertTx = raw.prepare(
      `INSERT INTO transactions
         (id, user_id, direction, direction_source, amount_cents, merchant, note, occurred_at, occurred_date,
          time_source, chat_at, category_id, category_source, category_confidence, status, source_modality,
          source_ref, anomaly_flag, idempotency_key, created_at, updated_at, entry_type, principal_cents)
       VALUES (?, 'u_001', 'income', 'category', 100000, '贷款', NULL, '2026-11-02T12:00:00+08:00',
               '2026-11-02', 'explicit', NULL, 12, 'rule', 0.9, 'confirmed', 'text', NULL, 0, ?, 
               '2026-11-02T12:00:00+08:00', '2026-11-02T12:00:00+08:00', ?, ?)`
    );
    insertTx.run('tx_loan_legacy', 'key_loan_legacy', 'normal', null);
    insertTx.run('tx_repay_legacy', 'key_repay_legacy', 'repayment', 100000);
    raw.close();

    const db = openDatabase(path);

    const repay = db.prepare('SELECT category_id FROM transactions WHERE id = ?').get('tx_repay_legacy') as {
      category_id: number;
    };
    expect(repay.category_id).toBe(17);
    const loan = db.prepare('SELECT entry_type FROM transactions WHERE id = ?').get('tx_loan_legacy') as {
      entry_type: string;
    };
    expect(loan.entry_type).toBe('loan');
    const versions = db.pragma('user_version', { simple: true });
    expect(versions).toBe(8);
    expect(db.pragma('foreign_key_check')).toEqual([]);
    const preset = db.prepare('SELECT name, liability_type FROM categories WHERE id = 17').get();
    expect(preset).toMatchObject({ name: '本金还款', liability_type: null });
    db.close();
  });
});
