<script setup lang="ts">
import { computed, inject, onBeforeUnmount } from 'vue';
import { routeLocationKey, routerKey } from 'vue-router';
import { captureContextKey, useCaptureFlow } from '../composables/useCaptureFlow';
import {
  openAssistantNewWindow,
  QUICK_PROMPTS,
  STANDALONE_ASSISTANT_PATH,
  useAssistantChat,
} from '../composables/useAssistantChat';
import ChatComposer from '../components/chat/ChatComposer.vue';
import ChatMessageStream from '../components/chat/ChatMessageStream.vue';

const route = inject(routeLocationKey, null);
const router = inject(routerKey, null);
const chat = useAssistantChat();
const hasProvider = inject(captureContextKey, null);
const captureFlow = hasProvider ? useCaptureFlow() : null;
const isStandalone = computed(() => route?.query.window === 'standalone');
const prepareFn = captureFlow ? (drafts: Parameters<typeof captureFlow.prepare>[0]) => captureFlow.prepare(drafts) : undefined;

function onPopout(ev: MouseEvent): void {
  if (openAssistantNewWindow()) ev.preventDefault();
}
function onSend(preset?: string): void { void chat.send(preset, prepareFn); }
function onSendAttachment(file: File, caption: string): void { void chat.sendAttachment(file, caption, prepareFn); }

onBeforeUnmount(() => chat.abort());
</script>

<template>
  <section class="assistant-page" :class="{ 'is-standalone': isStandalone }" aria-label="AI 助手对话">
    <header class="assistant-head">
      <div class="head-copy">
        <h1>AI 助手 · 问问其喵</h1>
        <p class="mode-badge" role="status">
          {{ isStandalone ? '独立对话窗口 · ' : '' }}{{ chat.isMock ? '演示模式 · 本地规则查账与草稿解析' : '真实模式 · AI 助手自由对话' }}
        </p>
      </div>
      <div class="head-actions">
        <div v-if="!chat.isMock" class="segmented" role="radiogroup" aria-label="对话模式">
          <label class="seg-option" :class="{ 'is-active': chat.mode.value === 'query' }">
            <input type="radio" name="assistant-mode" value="query" :checked="chat.mode.value === 'query'" @change="chat.mode.value = 'query'" />
            <span>查账问答</span>
          </label>
          <label class="seg-option" :class="{ 'is-active': chat.mode.value === 'capture' }">
            <input type="radio" name="assistant-mode" value="capture" :checked="chat.mode.value === 'capture'" @change="chat.mode.value = 'capture'" />
            <span>识别记账</span>
          </label>
        </div>
        <button type="button" class="window-link" @click="chat.reset()">清空对话</button>
        <a v-if="!isStandalone" :href="STANDALONE_ASSISTANT_PATH" target="_blank" rel="noopener noreferrer" class="window-link" @click="onPopout">独立新窗口打开 ↗</a>
        <a v-else href="/" class="window-link" @click.prevent="router?.push('/')">返回主应用</a>
      </div>
    </header>

    <div class="chips" aria-label="快捷问句">
      <button v-for="q in QUICK_PROMPTS" :key="q" type="button" class="chip" :disabled="chat.busy.value" @click="onSend(q)">{{ q }}</button>
    </div>

    <ChatMessageStream :messages="chat.messages.value" :busy="chat.busy.value" />

    <div class="composer-wrap">
      <ChatComposer
        v-model="chat.input.value"
        input-id="assistant-input"
        :busy="chat.busy.value"
        :placeholder="chat.isMock ? '问问账本，或直接说“中午吃饭花了 20 块”' : chat.mode.value === 'capture' ? '例如：午饭麻辣烫 24.5 元，或传小票/语音' : '自由提问账单、预算、消费分析，或直接说一笔消费'"
        @submit="onSend()"
        @submit-attachment="onSendAttachment"
        @abort="chat.abort()"
      />
    </div>
  </section>
</template>

<style scoped>
.assistant-page { display: flex; flex-direction: column; gap: var(--space-3); height: calc(100dvh - 7.5rem); }
.assistant-page.is-standalone { height: calc(100dvh - 2.5rem); }
.assistant-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-2); }
.head-copy h1 { margin: 0; font-size: var(--text-xl); color: var(--cosmos-lunar); }
.head-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
.mode-badge { margin: var(--space-1) 0 0; font-size: var(--text-xs); color: var(--color-text-muted); }
.segmented { display: inline-grid; grid-template-columns: repeat(2, minmax(0, 1fr)); padding: var(--space-1); background: var(--color-surface-muted); border-radius: var(--radius-md); gap: var(--space-1); }
.seg-option { position: relative; min-height: var(--size-touch); padding: 0 var(--space-3); display: inline-flex; align-items: center; justify-content: center; border-radius: var(--radius-sm); font-size: var(--text-sm); cursor: pointer; color: var(--color-text-muted); }
.seg-option input { position: absolute; opacity: 0; width: 1px; height: 1px; }
.seg-option.is-active { background: rgba(165, 180, 252, 0.22); border: var(--border-width) solid rgba(199, 231, 255, 0.28); color: var(--cosmos-lunar); font-weight: 600; box-shadow: var(--shadow-sm); }
.window-link { min-height: var(--size-touch); padding: var(--space-1) var(--space-3); border-radius: var(--radius-pill); border: var(--border-width) solid var(--cosmos-glass-edge-spec); background: var(--cosmos-glass-fill); color: var(--cosmos-ice); font: inherit; font-size: var(--text-xs); font-weight: 600; text-decoration: none; display: inline-flex; align-items: center; cursor: pointer; }
.chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.chip { min-height: 36px; padding: var(--space-1) var(--space-3); border: var(--border-width) solid var(--color-border); border-radius: var(--radius-pill); background: var(--color-surface); color: var(--cosmos-lunar); font: inherit; font-size: var(--text-xs); cursor: pointer; }
.composer-wrap { padding-bottom: env(safe-area-inset-bottom, 0px); }
@media (max-width: 767px) { .assistant-page { height: calc(100dvh - var(--size-bottom-nav) - 5.5rem); } .assistant-page.is-standalone { height: calc(100dvh - 2rem); } }
</style>
