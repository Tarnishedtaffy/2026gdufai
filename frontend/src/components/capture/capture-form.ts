import type { CaptureDraft } from '@gduf/capture-flow';
import { parseDateTime } from '../../utils/datetime';
import { centsToYuanNumber, yuanToCents } from '../../utils/money';

export type CaptureEditableField = 'amount' | 'merchant' | 'direction' | 'occurredAt' | 'rawText';

/** 只返回用户实际编辑的单个字段，避免表单展示精度影响未修改的原始字段。 */
export function parseCaptureEdit(field: CaptureEditableField, input: string | null): {
  patch: Partial<CaptureDraft> | null;
  error: string | null;
} {
  const raw = input?.trim() ?? '';
  if (field === 'rawText') {
    if (!raw) return { patch: null, error: '原始文本/备注不能为空。' };
    return { patch: { rawText: raw }, error: null };
  }
  if (field === 'amount') {
    if (raw && !/^\d+(?:\.\d{1,2})?$/.test(raw)) {
      return { patch: null, error: '金额请填写最多两位小数的元数值，未知时留空。' };
    }
    const cents = yuanToCents(raw);
    if (raw && (cents === null || !Number.isSafeInteger(cents))) {
      return { patch: null, error: '金额超出可处理范围，请核对。' };
    }
    return { patch: { amount: centsToYuanNumber(cents) }, error: null };
  }
  if (field === 'merchant') return { patch: { merchant: raw || null }, error: null };
  if (field === 'direction') {
    if (raw && raw !== 'expense' && raw !== 'income') return { patch: null, error: '请核对收支方向。' };
    return { patch: { direction: raw === 'expense' || raw === 'income' ? raw : null }, error: null };
  }
  const parsed = parseDateTime(raw);
  return parsed.error ? { patch: null, error: parsed.error } : { patch: { occurredAt: parsed.value }, error: null };
}

/** 从记录重构标准 8 字段可编辑草稿，用于被退回/拒绝后重新编辑。 */
export function draftFromRecord(record: CaptureDraft): CaptureDraft {
  return {
    amount: record.amount,
    merchant: record.merchant,
    occurredAt: record.occurredAt,
    direction: record.direction,
    confidence: record.confidence,
    rawText: record.rawText,
    modality: record.modality,
    sourceRef: record.sourceRef,
  };
}
