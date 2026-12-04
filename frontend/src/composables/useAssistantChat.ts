import { inject, ref, type InjectionKey, type Ref } from 'vue';
import type { CaptureDraft } from '@gduf/capture-flow';
import type { AssistantMessage } from '../components/AssistantCard.vue';
import { getCategories, getStats, listTransactions } from '../api/index';
import { sendAssistantChat, type AssistantChatTurn } from '../api/assistant';
import { recognize, uploadCaptureFile } from '../api/capture';
import { isMockEnabled } from '../api/request';
import { DEMO_TODAY } from '../mock/data';
import { answerKeywordQuery, answerQuestion, planLedgerQuery } from '../query';
import { nowIso } from '../utils/datetime';
import { createMockAttachmentDraft, looksLikeCaptureIntent, parseLocalCaptureText } from '../utils/local-capture-parser';
import { useChatSessions, type ChatThread } from './useChatSessions';

export const QUICK_PROMPTS = ['中午吃饭花了 20 块', '本月花了多少？', '上个月吃饭花了多少？', '近 7 天哪类花得最多？'] as const;
export const STANDALONE_ASSISTANT_PATH = '/assistant?window=standalone';
const makeWelcome = (): AssistantMessage => ({
  id: 'welcome', role: 'assistant', kind: 'text',
  text: '你好，我是其喵理财助手。你可以自由询问账单、预算与消费分析，也可以直接发一句话、小票或语音让我生成可核对草稿。',
});

export interface AssistantChatSession {
  isMock: boolean; mode: Ref<'query' | 'capture'>; input: Ref<string>; busy: Ref<boolean>;
  messages: Ref<AssistantMessage[]>; sessions: Ref<ChatThread[]>; activeSessionId: Ref<string>;
  send: (preset?: string, prepareDrafts?: (drafts: CaptureDraft[]) => void | boolean) => Promise<void>;
  sendAttachment: (file: File, caption?: string, prepareDrafts?: (drafts: CaptureDraft[]) => void | boolean) => Promise<void>;
  newThread: () => void; selectThread: (id: string) => void; deleteThread: (id: string) => void;
  reset: () => void; abort: () => void;
}
export const assistantChatKey: InjectionKey<AssistantChatSession> = Symbol('assistantChat');

export function openAssistantNewWindow(): Window | null {
  if (typeof window === 'undefined' || typeof window.open !== 'function') return null;
  return window.open(STANDALONE_ASSISTANT_PATH, 'qimiao-assistant-window', 'popup=yes,width=460,height=720,resizable=yes,scrollbars=yes');
}

const isValidDraftList = (v: unknown): v is CaptureDraft[] =>
  Array.isArray(v) && v.length > 0 && v.every(i => typeof i === 'object' && i !== null
    && typeof (i as CaptureDraft).rawText === 'string' && ((i as CaptureDraft).amount === null || typeof (i as CaptureDraft).amount === 'number'));

const buildChatHistory = (list: readonly AssistantMessage[]): AssistantChatTurn[] =>
  list.filter(i => i.id !== 'welcome' && i.kind !== 'error' && i.text.trim() !== '').slice(-12)
    .map(i => ({ role: i.role, content: i.text.trim() }));

export function createAssistantChat(
  openAccessPanel: () => void,
  defaultPrepareDrafts?: (drafts: CaptureDraft[]) => void | boolean,
): AssistantChatSession {
  const isMock = isMockEnabled();
  const mode = ref<'query' | 'capture'>('query');
  const input = ref('');
  const busy = ref(false);
  const threadStore = useChatSessions(makeWelcome);
  const messages = ref<AssistantMessage[]>([makeWelcome()]);
  let controller: AbortController | undefined;
  let runId = 0;

  const pushMsg = (msg: Omit<AssistantMessage, 'id'>) => {
    messages.value.push({ ...msg, id: `${Date.now()}-${messages.value.length}` });
    threadStore.syncActive(messages.value);
  };
  const cancel = () => { runId += 1; controller?.abort(); controller = undefined; busy.value = false; };
  const deliverDrafts = (drafts: unknown, replyText: string, run: number, prep?: (d: CaptureDraft[]) => void | boolean) => {
    if (!isValidDraftList(drafts)) throw new Error('识别结果格式异常，请重试。');
    const prepared = (prep ?? defaultPrepareDrafts)?.(drafts);
    if (run !== runId) return;
    pushMsg(prepared === false
      ? { role: 'assistant', kind: 'error', text: '草稿准备失败，请前往智能记账查看提示后再试。' }
      : { role: 'assistant', kind: 'drafts', text: replyText, drafts });
  };
  const handleError = (err: unknown, run: number, signal: AbortSignal) => {
    if (run !== runId || signal.aborted) return;
    if ((err as { code?: unknown })?.code === 'UNAUTHORIZED') openAccessPanel();
    pushMsg({ role: 'assistant', kind: 'error', text: err instanceof Error ? err.message : '请求失败，请重试。' });
  };

  async function runTask(userText: string, task: (run: number, signal: AbortSignal) => Promise<void>): Promise<void> {
    if (busy.value) return;
    pushMsg({ role: 'user', kind: 'text', text: userText });
    busy.value = true;
    const run = ++runId;
    const current = new AbortController();
    controller = current;
    try { await task(run, current.signal); }
    catch (err: unknown) { handleError(err, run, current.signal); }
    finally { if (run === runId) busy.value = false; }
  }

  async function send(preset?: string, prep?: (d: CaptureDraft[]) => void | boolean): Promise<void> {
    const text = (preset ?? input.value).trim();
    if (busy.value || !text) return;
    if (!preset) input.value = '';
    await runTask(text, async (run, signal) => {
      if (mode.value === 'capture' && !isMock) {
        const drafts = await recognize(text, signal);
        if (run === runId) deliverDrafts(drafts, `已为你生成 ${drafts.length} 条待确认草稿，可直接核对入库：`, run, prep);
      } else if (!isMock) {
        const res = await sendAssistantChat(buildChatHistory(messages.value), signal);
        if (run !== runId) return;
        if (Array.isArray(res.drafts) && res.drafts.length > 0) deliverDrafts(res.drafts, res.reply, run, prep);
        else pushMsg({ role: 'assistant', kind: 'answer', text: res.reply });
      } else if (mode.value === 'capture' || looksLikeCaptureIntent(text)) {
        deliverDrafts([parseLocalCaptureText(text, nowIso().slice(0, 10))], '已为你解析出 1 条待确认草稿，可在下方直接修改并入库：', run, prep);
      } else {
        const plan = planLedgerQuery(text, await getCategories(), DEMO_TODAY);
        const reply = plan.mode === 'stats'
          ? answerQuestion(plan, await getStats(plan.query))
          : answerKeywordQuery(plan, await listTransactions(plan.query, signal));
        if (run === runId) pushMsg({ role: 'assistant', kind: 'answer', text: reply });
      }
    });
  }

  async function sendAttachment(file: File, caption = '', prep?: (d: CaptureDraft[]) => void | boolean): Promise<void> {
    const note = caption.trim();
    const label = note ? `[附件 ${file.name}] ${note}` : `[上传附件] ${file.name}`;
    await runTask(label, async (run, signal) => {
      if (!isMock) {
        const uploaded = await uploadCaptureFile(file, signal);
        if (run !== runId) return;
        const drafts = await recognize(uploaded, signal);
        if (run === runId) deliverDrafts(drafts, `已识别附件「${file.name}」，可直接核对后确认入库：`, run, prep);
      } else {
        deliverDrafts([createMockAttachmentDraft(file, note, nowIso().slice(0, 10))], `已为「${file.name}」生成本地演示草稿，可直接编辑后入库：`, run, prep);
      }
    });
  }

  const swapMessages = (next: AssistantMessage[] | null) => { if (next) { cancel(); input.value = ''; messages.value = next; } };
  const newThread = () => swapMessages(threadStore.createThread());
  const selectThread = (id: string) => swapMessages(threadStore.selectThread(id));
  const deleteThread = (id: string) => swapMessages(threadStore.deleteThread(id));
  const reset = () => { cancel(); input.value = ''; messages.value = [makeWelcome()]; threadStore.syncActive(messages.value); };

  return {
    isMock, mode, input, busy, messages, sessions: threadStore.sessions, activeSessionId: threadStore.activeSessionId,
    send, sendAttachment, newThread, selectThread, deleteThread, reset, abort: cancel,
  };
}

export function useAssistantChat(): AssistantChatSession {
  return inject(assistantChatKey, null) ?? createAssistantChat(inject<() => void>('openAccessPanel', () => {}));
}
