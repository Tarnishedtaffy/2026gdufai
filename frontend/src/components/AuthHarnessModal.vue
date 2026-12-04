<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { hasAccessToken, setAccessToken } from '../api/access-token';
import { useAuthSession } from '../composables/useAuthSession';
import { captureContextKey, useCaptureFlow } from '../composables/useCaptureFlow';

const props = withDefaults(defineProps<{ keepMounted?: boolean }>(), { keepMounted: false });
const auth = useAuthSession();
const tokenInput = ref('');
const demoNickname = ref('星际旅人');
const showToken = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);

const existingProvider = inject(captureContextKey, null);
const captureSnapshot = existingProvider ? useCaptureFlow().snapshot : null;
watch(() => captureSnapshot?.value.error, (err) => {
  if (typeof err === 'string' && err.startsWith('UNAUTHORIZED:')) {
    auth.openLogin('token', '服务需要有效访问令牌，请核对后重试。');
  }
}, { flush: 'sync' });

watch(() => auth.modalOpen.value, (open) => {
  if (open) {
    error.value = auth.statusHint.value || null;
    if (auth.authMode.value === 'demo') demoNickname.value = auth.displayName.value;
  }
});

async function submitToken(): Promise<void> {
  if (busy.value) return;
  busy.value = true; error.value = null;
  const res = await auth.loginWithToken(tokenInput.value);
  busy.value = false;
  if (res.ok) tokenInput.value = '';
  else error.value = res.error ?? '请核对访问令牌。';
}

async function enterWithoutToken(): Promise<void> {
  if (busy.value) return;
  busy.value = true; error.value = null;
  const res = await auth.connectWithoutToken();
  busy.value = false;
  if (!res.ok) error.value = res.error ?? '需要访问令牌才能连接。';
}

function submitDemo(): void {
  error.value = null;
  const res = auth.loginAsDemo(demoNickname.value);
  if (!res.ok) error.value = res.error ?? '请输入演示昵称。';
}

function clearToken(): void {
  setAccessToken(''); tokenInput.value = ''; error.value = null;
}

function onKeydown(ev: KeyboardEvent): void {
  if (ev.key === 'Escape' && auth.modalOpen.value) auth.closeLogin();
}
onMounted(() => {
  if (!auth.isMock.value && !auth.modalOpen.value) auth.activeTab.value = 'token';
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('keydown', onKeydown);
});
onBeforeUnmount(() => {
  if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') window.removeEventListener('keydown', onKeydown);
});
</script>

<template>
  <div v-if="auth.modalOpen.value || props.keepMounted" class="harness-backdrop" :hidden="!auth.modalOpen.value" role="dialog" aria-modal="true" aria-labelledby="harness-title">
    <section class="harness-card">
      <header class="harness-head">
        <div class="brand-wrap">
          <span class="harness-logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2z" />
            </svg>
          </span>
          <div>
            <p class="eyebrow">Qimiao Ledger · Harness Access</p>
            <h2 id="harness-title">登录访问控制台</h2>
          </div>
        </div>
        <div class="head-right">
          <span class="env-pill" :class="{ 'is-real': !auth.isMock.value }">
            <i aria-hidden="true"></i>{{ auth.isMock.value ? '本地演示' : '真实服务端' }}
          </span>
          <button type="button" class="close-btn" aria-label="关闭登录界面" @click="auth.closeLogin()">关闭</button>
        </div>
      </header>

      <div class="tabs" role="tablist" aria-label="认证方式">
        <button type="button" role="tab" :aria-selected="auth.activeTab.value === 'token'" class="tab-btn"
          :class="{ 'is-active': auth.activeTab.value === 'token' }" @click="auth.activeTab.value = 'token'; error = null">
          服务令牌登录
        </button>
        <button type="button" role="tab" :aria-selected="auth.activeTab.value === 'demo'" class="tab-btn"
          :class="{ 'is-active': auth.activeTab.value === 'demo' }" @click="auth.activeTab.value = 'demo'; error = null">
          本地演示账号
        </button>
      </div>

      <form v-if="auth.activeTab.value === 'token'" id="api-access-form" class="harness-form" @submit.prevent="submitToken">
        <p class="lead">输入部署者提供的访问令牌（<code>APP_AUTH_TOKEN</code>），实时验证后进入记账工作台。</p>
        <label class="field" for="api-access-token">
          <span>访问令牌</span>
          <div class="input-row">
            <input id="api-access-token" :value="tokenInput" :type="showToken ? 'text' : 'password'"
              placeholder="输入 Bearer Access Token" autocomplete="off" spellcheck="false"
              @input="tokenInput = ($event.target as HTMLInputElement).value" />
            <button type="button" class="ghost-btn" @click="showToken = !showToken">{{ showToken ? '隐藏' : '显示' }}</button>
          </div>
        </label>
        <p v-if="error" class="alert-err" role="alert">{{ error }}</p>
        <p v-else class="status-note" role="status">
          {{ hasAccessToken ? '当前内存已持有访问令牌，可直接重试或替换新令牌。' : '未配置鉴权的开发环境可点击下方免密直连。' }}
        </p>
        <div class="actions">
          <button type="submit" class="primary-btn" :disabled="busy">{{ busy ? '验证中…' : '验证并进入' }}</button>
          <button type="button" class="secondary-btn" :disabled="busy" @click="enterWithoutToken">免密直连</button>
          <button v-if="hasAccessToken" type="button" class="ghost-btn" :disabled="busy" @click="clearToken">清除令牌</button>
        </div>
      </form>

      <form v-else class="harness-form" @submit.prevent="submitDemo">
        <p class="lead">以本地演示身份体验多轮对话、智能记账与统计报表，不向远端上传个人信息。</p>
        <label class="field" for="harness-demo-nick">
          <span>展示昵称</span>
          <input id="harness-demo-nick" :value="demoNickname" maxlength="20" placeholder="例如：星际旅人"
            @input="demoNickname = ($event.target as HTMLInputElement).value" />
        </label>
        <p v-if="error" class="alert-err" role="alert">{{ error }}</p>
        <div class="actions">
          <button type="submit" class="primary-btn">进入工作台</button>
          <button v-if="auth.authenticated.value" type="button" class="ghost-btn" @click="auth.logout()">退出登录</button>
        </div>
      </form>

      <footer class="harness-foot">会话令牌与演示身份仅保存在当前页面内存，刷新后自动清除。</footer>
    </section>
  </div>
</template>

<style scoped>
.harness-backdrop { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; padding: var(--space-4); background: radial-gradient(circle at 50% 24%, rgba(139, 124, 246, 0.16), transparent 55%), var(--color-modal-backdrop); backdrop-filter: blur(22px); }
.harness-backdrop[hidden] { display: none; }
.harness-card { width: min(100%, 27rem); padding: var(--space-5); border-radius: var(--radius-xl); background: var(--color-modal-bg); border: var(--border-width) solid rgba(165, 180, 252, 0.28); box-shadow: 0 28px 72px rgba(3, 2, 10, 0.8), inset 0 1px 0 rgba(244, 242, 255, 0.14); display: flex; flex-direction: column; gap: var(--space-4); color: var(--cosmos-lunar); }
.harness-head { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--space-2); }
.brand-wrap { display: flex; align-items: center; gap: var(--space-3); }
.harness-logo { width: 38px; height: 38px; border-radius: var(--radius-md); display: grid; place-items: center; background: linear-gradient(135deg, rgba(165, 180, 252, 0.25), rgba(139, 124, 246, 0.18)); border: var(--border-width) solid rgba(199, 231, 255, 0.3); color: var(--cosmos-ice); }
.eyebrow { margin: 0; font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--cosmos-slate); }
h2 { margin: 2px 0 0; font-size: var(--text-lg); }
.head-right { display: flex; align-items: center; gap: 6px; }
.env-pill { display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border-radius: var(--radius-pill); font-size: 11px; background: rgba(165, 180, 252, 0.12); color: var(--cosmos-periwinkle); border: var(--border-width) solid rgba(165, 180, 252, 0.2); }
.env-pill i { width: 6px; height: 6px; border-radius: 50%; background: var(--cosmos-periwinkle); }
.env-pill.is-real { background: rgba(125, 226, 176, 0.12); color: var(--color-success); border-color: rgba(125, 226, 176, 0.28); }
.env-pill.is-real i { background: var(--color-success); }
.close-btn, .ghost-btn, .secondary-btn { min-height: 36px; padding: 6px 12px; border-radius: var(--radius-md); border: var(--border-width) solid var(--color-border); background: rgba(255, 255, 255, 0.04); color: var(--cosmos-lunar); font: inherit; font-size: var(--text-xs); cursor: pointer; }
.tabs { display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px; padding: 4px; border-radius: var(--radius-md); background: rgba(255, 255, 255, 0.04); border: var(--border-width) solid var(--color-border); }
.tab-btn { min-height: 38px; border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--cosmos-slate); font: inherit; font-size: var(--text-sm); cursor: pointer; }
.tab-btn.is-active { background: rgba(165, 180, 252, 0.2); color: var(--cosmos-lunar); font-weight: 600; }
.harness-form { display: flex; flex-direction: column; gap: var(--space-3); }
.lead { margin: 0; font-size: var(--text-xs); color: var(--cosmos-slate); line-height: 1.5; }
.field { display: flex; flex-direction: column; gap: 6px; font-size: var(--text-sm); }
.input-row { display: flex; gap: var(--space-2); }
.field input { flex: 1; min-width: 0; min-height: var(--size-touch); padding: var(--space-2) var(--space-3); border-radius: var(--radius-md); border: var(--border-width) solid rgba(244, 242, 255, 0.16); background: var(--color-input-bg); color: var(--cosmos-lunar); font: inherit; font-size: var(--text-sm); }
.alert-err { margin: 0; padding: var(--space-2) var(--space-3); border-radius: var(--radius-md); background: var(--color-danger-bg); color: var(--color-danger); font-size: var(--text-xs); }
.status-note { margin: 0; font-size: var(--text-xs); color: var(--cosmos-slate); }
.actions { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: 2px; }
.primary-btn { flex: 1; min-height: var(--size-touch); padding: var(--space-2) var(--space-4); border: 0; border-radius: var(--radius-md); background: var(--cta-night); color: var(--cosmos-mid); font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer; }
.primary-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.harness-foot { padding-top: var(--space-2); border-top: var(--border-width) solid var(--color-border); font-size: 11px; color: var(--cosmos-slate); text-align: center; }
</style>
