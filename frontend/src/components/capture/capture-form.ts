import type { CaptureDraft } from '@gduf/capture-flow';
import { deviceDateKey, deviceNowIso, parseDateTime } from '../../utils/datetime';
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

/** 为缺失发生时间的草稿补齐当前主设备日期时间。 */
export function withDefaultDeviceOccurredAt(drafts: CaptureDraft[]): CaptureDraft[] {
  const fallback = deviceNowIso();
  return drafts.map(d => (d.occurredAt ? d : { ...d, occurredAt: fallback }));
}

/** 生成两条基于主设备今日日期的虚构示例草稿。 */
export function createSampleDrafts(today = deviceDateKey()): CaptureDraft[] {
  const c = { merchant: null, direction: 'expense' as const, confidence: null, modality: 'text' as const, sourceRef: null };
  return [
    { ...c, rawText: '虚构示例：午饭 24.5 元', amount: 24.5, occurredAt: `${today}T12:00:00+08:00` },
    { ...c, rawText: '虚构示例：咖啡，金额待补', amount: null, occurredAt: `${today}T15:00:00+08:00` },
  ];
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
