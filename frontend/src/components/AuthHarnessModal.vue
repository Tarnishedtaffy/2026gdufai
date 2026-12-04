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
  if (!open) return;
  error.value = auth.statusHint.value || null;
  if (auth.authMode.value === 'demo') demoNickname.value = auth.displayName.value;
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
function clearToken(): void { setAccessToken(''); tokenInput.value = ''; error.value = null; }
function onKeydown(ev: KeyboardEvent): void { if (ev.key === 'Escape' && auth.modalOpen.value) auth.closeLogin(); }
onMounted(() => {
  if (!auth.isMock.value && !auth.modalOpen.value) auth.activeTab.value = 'token';
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('keydown', onKeydown);
});
onBeforeUnmount(() => {
  if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') window.removeEventListener('keydown', onKeydown);
});
</script>

<template>
  <div v-if="auth.modalOpen.value || props.keepMounted" class="harness-backdrop" :hidden="!auth.modalOpen.value"
    role="dialog" aria-modal="true" aria-labelledby="harness-title" @click.self="auth.closeLogin()">
    <section class="harness-card">
      <aside class="showcase-pane" aria-hidden="true">
        <svg class="orbit-art" viewBox="0 0 220 220" fill="none">
          <circle cx="110" cy="110" r="96" stroke="currentColor" stroke-dasharray="4 6" stroke-opacity="0.45" />
          <circle cx="110" cy="110" r="66" stroke="currentColor" stroke-opacity="0.3" />
          <circle cx="110" cy="14" r="3.5" fill="#c7e7ff" /><circle cx="176" cy="110" r="2.5" fill="#a5b4fc" />
        </svg>
        <div class="showcase-top">
          <div class="brand-row">
            <span class="harness-logo"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2z" /></svg></span>
            <span class="brand-name">其喵理财助手</span>
          </div>
          <p class="showcase-title">在星空下，把每笔收支理得清清楚楚</p>
          <p class="showcase-desc">一句话、一张小票或一段语音，串联智能记账、消费统计与月度预算。</p>
        </div>
        <ul class="trust-list">
          <li><i class="dot-ice"></i><span>访问令牌仅存于当前页面内存，刷新即自动清除</span></li>
          <li><i class="dot-peri"></i><span>支持真实服务端鉴权、免密开发直连与本地演示切换</span></li>
        </ul>
      </aside>
      <div class="form-pane">
        <header class="pane-head">
          <div class="head-meta">
            <div class="mobile-brand"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2z" /></svg><span>其喵理财助手</span></div>
            <h2 id="harness-title">连接你的工作台</h2>
            <p class="env-status" :class="{ 'is-real': !auth.isMock.value }"><i aria-hidden="true"></i><span>{{ auth.isMock.value ? '本地演示模式' : '真实服务端' }}</span></p>
          </div>
          <button type="button" class="close-btn" aria-label="关闭登录界面" @click="auth.closeLogin()"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" /></svg></button>
        </header>
        <div class="tabs" role="tablist" aria-label="认证方式">
          <button type="button" role="tab" :aria-selected="auth.activeTab.value === 'token'" class="tab-btn"
            :class="{ 'is-active': auth.activeTab.value === 'token' }" @click="auth.activeTab.value = 'token'; error = null">服务令牌</button>
          <button type="button" role="tab" :aria-selected="auth.activeTab.value === 'demo'" class="tab-btn"
            :class="{ 'is-active': auth.activeTab.value === 'demo' }" @click="auth.activeTab.value = 'demo'; error = null">本地演示</button>
        </div>
        <form v-if="auth.activeTab.value === 'token'" id="api-access-form" class="harness-form" @submit.prevent="submitToken">
          <p class="lead">输入部署者提供的访问令牌（<code>APP_AUTH_TOKEN</code>），实时验证后同步云端账单。</p>
          <div class="field">
            <div class="field-head">
              <label for="api-access-token">访问令牌</label>
              <button v-if="hasAccessToken" type="button" class="link-btn" :disabled="busy" @click="clearToken">清除令牌</button>
            </div>
            <div class="input-wrap">
              <input id="api-access-token" :value="tokenInput" :type="showToken ? 'text' : 'password'" placeholder="输入 Bearer Access Token"
                autocomplete="off" spellcheck="false" @input="tokenInput = ($event.target as HTMLInputElement).value" />
              <button type="button" class="eye-btn" :aria-label="showToken ? '隐藏令牌' : '显示令牌'" :aria-pressed="showToken" @click="showToken = !showToken">
                <svg v-if="showToken" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.8 21.8 0 0 1 5.06-6.94" /><path d="M1 1l22 22" /><path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.78 21.78 0 0 1-2.16 3.19" /></svg>
                <svg v-else viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
              </button>
            </div>
          </div>
          <p v-if="error" class="alert-err" role="alert">{{ error }}</p>
          <p v-else-if="hasAccessToken" class="status-note" role="status">当前内存已持有访问令牌，可直接提交校验或更换新令牌。</p>
          <button type="submit" class="primary-btn" :disabled="busy">{{ busy ? '验证中…' : '验证并进入' }}</button>
          <div class="divider" aria-hidden="true"><span>或</span></div>
          <button type="button" class="secondary-btn" :disabled="busy" @click="enterWithoutToken">未配置鉴权？免密直连进入</button>
        </form>
        <form v-else class="harness-form" @submit.prevent="submitDemo">
          <p class="lead">以本地演示身份体验多轮对话、智能记账与统计，不上传个人信息。</p>
          <div class="field">
            <label for="harness-demo-nick">展示昵称</label>
            <input id="harness-demo-nick" :value="demoNickname" maxlength="20" placeholder="例如：星际旅人"
              @input="demoNickname = ($event.target as HTMLInputElement).value" />
          </div>
          <p v-if="error" class="alert-err" role="alert">{{ error }}</p>
          <button type="submit" class="primary-btn">进入演示工作台</button>
          <button v-if="auth.authenticated.value" type="button" class="secondary-btn" @click="auth.logout()">退出登录</button>
        </form>
        <footer class="mobile-foot">会话令牌与演示身份仅存于当前页面内存，刷新自动清除。</footer>
      </div>
    </section>
  </div>
</template>

<style scoped>
.harness-backdrop { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; padding: var(--space-4); overflow-y: auto; background: radial-gradient(circle at 50% 24%, rgba(139, 124, 246, 0.16), transparent 55%), var(--color-modal-backdrop); backdrop-filter: blur(22px); }
.harness-backdrop[hidden] { display: none; }
.harness-card { width: min(100%, 49rem); min-height: 28.5rem; display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); border-radius: 22px; overflow: hidden; background: var(--color-modal-bg); border: var(--border-width) solid rgba(165, 180, 252, 0.22); box-shadow: 0 28px 80px rgba(3, 2, 10, 0.85), inset 0 1px 0 rgba(244, 242, 255, 0.14); color: var(--cosmos-lunar); animation: harness-enter var(--motion-base) var(--ease-out-expo); }
.showcase-pane { position: relative; overflow: hidden; padding: 28px; display: flex; flex-direction: column; justify-content: space-between; gap: var(--space-6); border-right: var(--border-width) solid var(--color-border); background: radial-gradient(circle at 18% 18%, rgba(139, 124, 246, 0.24), transparent 64%), radial-gradient(circle at 82% 88%, rgba(49, 46, 129, 0.34), transparent 60%), var(--cosmos-deep); }
.orbit-art { position: absolute; right: -88px; bottom: -88px; width: 270px; height: 270px; color: var(--cosmos-periwinkle); pointer-events: none; animation: harness-orbit 80s linear infinite; }
.showcase-top { position: relative; z-index: 1; display: flex; flex-direction: column; gap: var(--space-3); }
.brand-row { display: inline-flex; align-items: center; gap: 10px; }
.harness-logo { width: 38px; height: 38px; border-radius: 10px; display: grid; place-items: center; background: linear-gradient(135deg, rgba(165, 180, 252, 0.22), rgba(139, 124, 246, 0.16)); border: var(--border-width) solid rgba(199, 231, 255, 0.26); color: var(--cosmos-ice); }
.brand-name { font-size: var(--text-sm); font-weight: 600; color: var(--cosmos-lunar); }
.showcase-title { margin: 8px 0 0; font-family: var(--font-display); font-size: var(--text-xl); font-weight: 600; line-height: 1.38; letter-spacing: -0.02em; color: var(--cosmos-lunar); }
.showcase-desc, .lead { margin: 0; font-size: var(--text-xs); line-height: 1.55; color: var(--cosmos-slate); }
.trust-list { position: relative; z-index: 1; list-style: none; margin: 0; padding: var(--space-4) 0 0; border-top: var(--border-width) solid var(--color-border); display: flex; flex-direction: column; gap: 10px; font-size: var(--text-xs); color: var(--cosmos-slate); line-height: 1.5; }
.trust-list li { display: flex; align-items: flex-start; gap: 8px; }
.trust-list i { width: 6px; height: 6px; border-radius: 50%; margin-top: 6px; flex-shrink: 0; }
.dot-ice { background: var(--cosmos-ice); } .dot-peri { background: var(--cosmos-periwinkle); }
.form-pane { padding: 28px; display: flex; flex-direction: column; gap: var(--space-4); min-width: 0; }
.pane-head { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--space-3); }
.head-meta { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.mobile-brand { display: none; align-items: center; gap: 6px; font-size: var(--text-xs); font-weight: 600; color: var(--cosmos-ice); }
h2 { margin: 0; font-family: var(--font-display); font-size: var(--text-lg); font-weight: 600; line-height: 1.3; color: var(--cosmos-lunar); }
.env-status { margin: 0; display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-xs); color: var(--cosmos-periwinkle); }
.env-status i { width: 6px; height: 6px; border-radius: 50%; background: var(--cosmos-periwinkle); box-shadow: 0 0 8px var(--cosmos-periwinkle); }
.env-status.is-real { color: var(--color-success); } .env-status.is-real i { background: var(--color-success); box-shadow: 0 0 8px var(--color-success); }
.close-btn { width: 34px; height: 34px; padding: 0; border-radius: 50%; border: var(--border-width) solid var(--color-border); background: rgba(255, 255, 255, 0.04); color: var(--cosmos-slate); display: grid; place-items: center; cursor: pointer; flex-shrink: 0; transition: background-color var(--motion-fast) ease, color var(--motion-fast) ease; }
.close-btn:hover, .eye-btn:hover { background: rgba(255, 255, 255, 0.1); color: var(--cosmos-lunar); }
.tabs { display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px; padding: 4px; border-radius: var(--radius-lg); background: rgba(255, 255, 255, 0.04); border: var(--border-width) solid var(--color-border); }
.tab-btn { min-height: 36px; border: 0; border-radius: var(--radius-md); background: transparent; color: var(--cosmos-slate); font: inherit; font-size: var(--text-xs); font-weight: 500; cursor: pointer; transition: background-color var(--motion-fast) ease, color var(--motion-fast) ease; }
.tab-btn.is-active { background: rgba(165, 180, 252, 0.2); color: var(--cosmos-lunar); font-weight: 600; }
.harness-form { display: flex; flex-direction: column; gap: var(--space-3); }
.lead code { font-family: var(--font-mono); color: var(--cosmos-ice); }
.field { display: flex; flex-direction: column; gap: 6px; font-size: var(--text-xs); font-weight: 500; color: var(--cosmos-lunar); }
.field-head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); }
.link-btn { border: 0; padding: 0; background: transparent; color: var(--cosmos-slate); font: inherit; font-size: var(--text-xs); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.link-btn:hover:not(:disabled) { color: var(--cosmos-lunar); }
.input-wrap { position: relative; display: flex; align-items: center; }
.field input { width: 100%; min-width: 0; min-height: var(--size-touch); padding: var(--space-2) var(--space-3); border-radius: var(--radius-lg); border: var(--border-width) solid rgba(244, 242, 255, 0.16); background: var(--color-input-bg); color: var(--cosmos-lunar); font: inherit; font-size: var(--text-sm); transition: border-color var(--motion-fast) ease, box-shadow var(--motion-fast) ease; }
.input-wrap input { padding-right: 44px; }
.field input:focus { outline: none; border-color: rgba(165, 180, 252, 0.65); box-shadow: 0 0 0 3px rgba(139, 124, 246, 0.22); }
.eye-btn { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); width: 32px; height: 32px; padding: 0; border: 0; border-radius: var(--radius-md); background: transparent; color: var(--cosmos-slate); display: grid; place-items: center; cursor: pointer; transition: background-color var(--motion-fast) ease, color var(--motion-fast) ease; }
.alert-err { margin: 0; padding: 10px var(--space-3); border-radius: var(--radius-lg); border: var(--border-width) solid rgba(243, 163, 163, 0.26); background: var(--color-danger-bg); color: var(--color-danger); font-size: var(--text-xs); line-height: 1.45; }
.status-note { margin: 0; font-size: var(--text-xs); color: var(--cosmos-ice); line-height: 1.45; }
.primary-btn { width: 100%; min-height: var(--size-touch); padding: var(--space-2) var(--space-4); border: 0; border-radius: var(--radius-lg); background: var(--cta-night); color: var(--cosmos-void); font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer; box-shadow: 0 8px 24px rgba(165, 180, 252, 0.16); transition: filter var(--motion-fast) ease, opacity var(--motion-fast) ease; }
.primary-btn:hover:not(:disabled) { filter: brightness(1.04); } .primary-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.divider { display: flex; align-items: center; gap: var(--space-3); color: var(--cosmos-slate); font-size: var(--text-xs); }
.divider::before, .divider::after { content: ""; flex: 1; height: 1px; background: var(--color-border); }
.secondary-btn { width: 100%; min-height: 40px; padding: var(--space-2) var(--space-3); border-radius: var(--radius-lg); border: var(--border-width) solid var(--color-border); background: rgba(255, 255, 255, 0.03); color: var(--cosmos-lunar); font: inherit; font-size: var(--text-xs); font-weight: 500; cursor: pointer; transition: background-color var(--motion-fast) ease, border-color var(--motion-fast) ease; }
.secondary-btn:hover:not(:disabled) { background: rgba(255, 255, 255, 0.07); border-color: rgba(165, 180, 252, 0.28); }
.mobile-foot { display: none; padding-top: var(--space-2); border-top: var(--border-width) solid var(--color-border); font-size: var(--text-xs); color: var(--cosmos-slate); text-align: center; }
@keyframes harness-enter { from { opacity: 0; transform: translateY(8px) scale(0.99); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes harness-orbit { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
@media (max-width: 767px) { .harness-card { width: min(100%, 25rem); min-height: 0; grid-template-columns: 1fr; } .showcase-pane { display: none; } .form-pane { padding: 22px 20px; } .mobile-brand { display: inline-flex; } .field input { font-size: max(16px, var(--text-base)); } .mobile-foot { display: block; } }
@media (prefers-reduced-motion: reduce) { .harness-card, .orbit-art { animation: none; } }
</style>
