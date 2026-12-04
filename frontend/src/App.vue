<script setup lang="ts">
import { computed, provide, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppNav from './components/AppNav.vue';
import AuthHarnessModal from './components/AuthHarnessModal.vue';
import AssistantFloatWindow from './components/AssistantFloatWindow.vue';
import { captureContextKey } from './composables/useCaptureFlow';
import { assistantChatKey, createAssistantChat } from './composables/useAssistantChat';
import { useAuthSession } from './composables/useAuthSession';
import { getDemoUserId } from './api/request';
import { nowIso } from './utils/datetime';

// 单用户演示身份由部署配置提供；同一应用生命周期内的会话标识保持稳定。
const sessionId = crypto.randomUUID();
provide(captureContextKey, () => {
  const sentAt = nowIso();
  return { sessionId, userId: getDemoUserId(), sentAt, chatAt: sentAt };
});

const auth = useAuthSession();
const openAccessPanel = () => { auth.openLogin('token'); };
provide('openAccessPanel', openAccessPanel);
provide(assistantChatKey, createAssistantChat(openAccessPanel));

const route = useRoute();
const router = useRouter();
const activePath = computed(() => route.path);
const isHome = computed(() => route.path === '/');
const isStandaloneWindow = computed(() => route.path === '/assistant' && route.query.window === 'standalone');
const hideFloatWindow = computed(() => route.path === '/' || route.path === '/assistant');
const keepAuthMounted = computed(() => !auth.isMock.value && route.meta.requiresApi !== false);

watch(() => route.query.auth, (mode) => {
  if (mode === 'login') auth.openLogin();
}, { immediate: true });

watch(() => auth.modalOpen.value, (open) => {
  if (!open && route.query.auth === 'login') {
    const nextQuery = { ...route.query };
    delete nextQuery.auth;
    void router.replace({ path: route.path, query: nextQuery });
  }
});
</script>

<template>
  <div class="app-shell" :class="{ 'is-home': isHome, 'is-standalone-window': isStandaloneWindow }">
    <AppNav v-if="!isStandaloneWindow && !isHome" :active="activePath" />
    <main class="app-main">
      <RouterView />
    </main>
    <AuthHarnessModal :keep-mounted="keepAuthMounted" />
    <AssistantFloatWindow :hidden="hideFloatWindow" />
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100dvh;
}

.app-main {
  max-width: var(--size-container);
  margin: 0 auto;
  padding: var(--space-5) var(--space-4);
}

.app-shell.is-home .app-main {
  max-width: none;
  margin: 0;
  padding: 0;
  min-height: 100dvh;
  position: relative;
  z-index: 1;
}

.app-shell.is-standalone-window .app-main {
  max-width: 46rem;
  padding: var(--space-4) var(--space-3);
}

/* 全站配色由 tokens.css :root 统一提供；is-home 只负责首页增强层 */
.app-shell.is-home {
  position: relative;
  background: var(--bg-night);
}

@media (max-width: 767px) {
  .app-shell:not(.is-home) .app-main {
    padding: var(--space-4) var(--space-3) calc(var(--size-bottom-nav) + env(safe-area-inset-bottom, 0px) + var(--space-4));
  }
  .app-shell :deep(.links) {
    background: rgba(7, 5, 16, 0.92);
    border-top-color: rgba(244, 242, 255, 0.06);
    box-shadow: 0 -16px 32px rgba(5, 3, 10, 0.55);
  }
}
</style>
