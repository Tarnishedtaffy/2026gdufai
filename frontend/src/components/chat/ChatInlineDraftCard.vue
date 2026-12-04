<script setup lang="ts">
import { inject, reactive, ref, watch } from 'vue';
import { routerKey } from 'vue-router';
import type { CaptureDraft, CaptureResult } from '@gduf/capture-flow';
import { importBatch } from '../../api/index';
import { getDemoUserId } from '../../api/request';
import { useCategories } from '../../composables/useCategories';
import { captureContextKey, useCaptureFlow } from '../../composables/useCaptureFlow';
import type { PatchedTransaction, TransactionItem } from '../../types/contract';
import { deviceDateTimeLocal, deviceNowIso, parseDateTime, toDatetimeLocal } from '../../utils/datetime';
import { centsToYuanNumber, yuanToCents } from '../../utils/money';
import TransactionEditDialog from '../transactions/TransactionEditDialog.vue';

const props = defineProps<{ drafts: CaptureDraft[] }>();
const router = inject(routerKey, null);
const openAccessPanel = inject<() => void>('openAccessPanel', () => {});
const hasProvider = inject(captureContextKey, null);
const captureFlow = hasProvider ? useCaptureFlow() : null;
const { categories, loadCategories } = useCategories();

interface EditableDraftRow {
  rawText: string; amount: string; merchant: string; occurredAt: string;
  direction: CaptureDraft['direction']; modality: CaptureDraft['modality']; sourceRef: string | null;
  saving: boolean; error: string | null; result: CaptureResult | null; voided: boolean;
}

const rows = reactive<EditableDraftRow[]>([]);
const editTarget = ref<{ idx: number; tx: TransactionItem } | null>(null);

watch(() => props.drafts, (list) => {
  rows.splice(0, rows.length, ...list.map(d => ({
    rawText: d.rawText, amount: d.amount === null ? '' : String(d.amount),
    merchant: d.merchant ?? '', occurredAt: toDatetimeLocal(d.occurredAt) || deviceDateTimeLocal(),
    direction: d.direction, modality: d.modality, sourceRef: d.sourceRef,
    saving: false, error: null, result: null, voided: false,
  })));
}, { immediate: true });

async function confirmOne(idx: number): Promise<void> {
  const row = rows[idx];
  if (!row || row.saving || row.result?.status === 'confirmed') return;
  row.error = null;
  const rawAmt = row.amount.trim();
  if (!rawAmt || !/^\d+(?:\.\d{1,2})?$/.test(rawAmt)) { row.error = '请填写有效的正数金额（元）。'; return; }
  const cents = yuanToCents(rawAmt);
  if (cents === null || cents <= 0 || !Number.isSafeInteger(cents)) { row.error = '金额须大于 0。'; return; }
  const time = parseDateTime(row.occurredAt);
  if (time.error) { row.error = time.error; return; }
  if (!row.direction) { row.error = '请选择收支方向。'; return; }
  row.saving = true;
  try {
    const sentAt = deviceNowIso();
    const recordId = `r_chat_${crypto.randomUUID()}`;
    const res = await importBatch({
      version: 1,
      batchId: `b_chat_${crypto.randomUUID()}`,
      sentAt,
      records: [{
        recordId,
        userId: getDemoUserId(),
        direction: row.direction,
        amount: centsToYuanNumber(cents),
        merchant: row.merchant.trim() || null,
        occurredAt: time.value ?? sentAt,
        chatAt: sentAt,
        rawText: row.rawText.trim() || '对话记账',
        modality: row.modality,
        sourceRef: row.sourceRef,
        confidence: null,
        idempotencyKey: `chat:${recordId}`,
      }],
    });
    const first = res.results[0];
    if (!first) throw new Error('未返回入库回执。');
    row.result = first;
    if (first.status !== 'confirmed' && first.status !== 'duplicate') {
      row.error = '信息仍不完整，请核对金额/方向或前往核对台处理。';
    }
  } catch (err: unknown) {
    if ((err as { code?: unknown })?.code === 'UNAUTHORIZED') openAccessPanel();
    row.error = err instanceof Error ? err.message : '入库失败，请重试。';
  } finally { row.saving = false; }
}

async function openEdit(idx: number): Promise<void> {
  const row = rows[idx];
  if (!row?.result?.transactionId) return;
  await loadCategories();
  const cents = yuanToCents(row.amount.trim()) ?? 100;
  const iso = row.result.occurredAt ?? parseDateTime(row.occurredAt).value ?? deviceNowIso();
  editTarget.value = {
    idx,
    tx: {
      id: row.result.transactionId,
      direction: row.result.direction ?? row.direction ?? 'expense',
      amountCents: cents,
      merchant: row.merchant.trim() || null,
      rawText: row.rawText,
      occurredAt: iso,
      occurredDate: iso.slice(0, 10),
      category: row.result.category ? { ...row.result.category, color: '#a5b4fc', icon: 'tag' } : null,
      categoryConfidence: null,
      sourceModality: row.modality,
      sourceRef: row.sourceRef,
      status: 'confirmed',
      anomalyFlag: null,
    },
  };
}

function onPatched(updated: PatchedTransaction): void {
  if (!editTarget.value) return;
  const row = rows[editTarget.value.idx];
  if (!row) return;
  row.merchant = updated.merchant ?? '';
  row.amount = String(centsToYuanNumber(updated.amountCents) ?? '');
  row.direction = updated.direction;
  row.occurredAt = toDatetimeLocal(updated.occurredAt);
  if (row.result) row.result = { ...row.result, direction: updated.direction, occurredAt: updated.occurredAt, category: updated.category };
}

function onVoided(): void {
  if (!editTarget.value) return;
  const row = rows[editTarget.value.idx];
  if (row) row.voided = true;
}

function goCapturePage(): void {
  captureFlow?.prepare(props.drafts);
  void router?.push('/capture');
}
</script>

<template>
  <div class="inline-drafts">
    <div v-for="(row, idx) in rows" :key="idx" class="draft-item">
      <div v-if="row.result?.status === 'confirmed' || row.result?.status === 'duplicate'" class="confirmed-box" role="status">
        <span>{{ row.voided ? '已作废该账单' : row.result.status === 'duplicate' ? '已沿用原账单' : '已入库' }} · {{ row.merchant || row.rawText }} · ¥{{ row.amount }}</span>
        <div class="confirmed-actions">
          <span v-if="row.result.category" class="cat-tag">{{ row.result.category.name }}</span>
          <button v-if="!row.voided && row.result.transactionId" type="button" class="mini-btn" @click="openEdit(idx)">修改账单</button>
        </div>
      </div>
      <template v-else>
        <div class="draft-grid">
          <label><span>金额(元)</span><input v-model="row.amount" inputmode="decimal" placeholder="20.00" /></label>
          <label><span>方向</span>
            <select v-model="row.direction"><option :value="null">未知</option><option value="expense">支出</option><option value="income">收入</option></select>
          </label>
          <label><span>商户</span><input v-model="row.merchant" placeholder="商户名称" /></label>
          <label><span>时间</span><input v-model="row.occurredAt" type="datetime-local" /></label>
          <label class="span-2"><span>备注/原文</span><input v-model="row.rawText" /></label>
        </div>
        <p v-if="row.error" class="draft-err" role="alert">{{ row.error }}</p>
        <div class="draft-actions">
          <button type="button" class="confirm-btn" :disabled="row.saving" @click="confirmOne(idx)">{{ row.saving ? '入库中…' : '确认入库' }}</button>
        </div>
      </template>
    </div>
    <a href="/capture" class="draft-link" @click.prevent="goCapturePage">前往智能记账核对并提交 →</a>
    <TransactionEditDialog :open="editTarget !== null" :transaction="editTarget?.tx ?? null" :categories="categories" @close="editTarget = null" @saved="onPatched" @voided="onVoided" />
  </div>
</template>

<style scoped>
.inline-drafts { display: flex; flex-direction: column; gap: 8px; padding-top: var(--space-2); border-top: var(--border-width) solid var(--color-border); }
.draft-item { padding: 10px; border-radius: var(--radius-md); background: rgba(255, 255, 255, 0.03); border: var(--border-width) solid rgba(244, 242, 255, 0.12); display: flex; flex-direction: column; gap: 8px; }
.draft-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.draft-grid label { display: flex; flex-direction: column; gap: 3px; font-size: 11px; color: var(--cosmos-slate); min-width: 0; }
.draft-grid .span-2 { grid-column: 1 / -1; }
.draft-grid input, .draft-grid select { width: 100%; min-height: 34px; min-width: 0; padding: 4px 8px; border-radius: var(--radius-sm); border: var(--border-width) solid var(--color-border); background: var(--color-input-bg); color: var(--cosmos-lunar); font: inherit; font-size: var(--text-xs); }
.draft-actions, .confirmed-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.confirm-btn, .mini-btn { min-height: 32px; padding: 4px 12px; border-radius: var(--radius-pill); border: 0; background: var(--color-primary); color: var(--color-primary-contrast); font: inherit; font-size: var(--text-xs); font-weight: 600; cursor: pointer; }
.mini-btn { background: rgba(165, 180, 252, 0.16); color: var(--cosmos-lunar); border: var(--border-width) solid rgba(165, 180, 252, 0.32); }
.confirmed-box { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; font-size: var(--text-xs); color: var(--color-success); }
.cat-tag { padding: 2px 8px; border-radius: var(--radius-pill); background: rgba(125, 226, 176, 0.14); color: var(--color-success); }
.draft-err { margin: 0; font-size: var(--text-xs); color: var(--color-danger); }
.draft-link { align-self: flex-start; font-size: var(--text-xs); font-weight: 600; color: var(--color-primary); text-decoration: none; }
@media (max-width: 600px) { .draft-grid { grid-template-columns: 1fr; } .draft-grid input, .draft-grid select { min-height: var(--size-touch); font-size: var(--text-base); } }
</style>
