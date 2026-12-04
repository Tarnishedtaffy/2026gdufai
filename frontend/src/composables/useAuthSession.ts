import { computed, ref } from 'vue';
import { getCategories } from '../api/index';
import { getAccessToken, hasAccessToken, setAccessToken } from '../api/access-token';
import { isMockEnabled } from '../api/request';

export type AuthTab = 'token' | 'demo';
export type AuthMode = 'guest' | 'token' | 'demo';

const modalOpen = ref(false);
const activeTab = ref<AuthTab>('token');
const authenticated = ref(false);
const authMode = ref<AuthMode>('guest');
const displayName = ref('访客');
const statusHint = ref('');

/** 重置认证会话态（供单元测试隔离调用）。 */
export function resetAuthSessionForTest(): void {
  setAccessToken('');
  modalOpen.value = false;
  activeTab.value = isMockEnabled() ? 'demo' : 'token';
  authenticated.value = false;
  authMode.value = 'guest';
  displayName.value = isMockEnabled() ? '演示访客' : '未验证会话';
  statusHint.value = '';
}

/** DeepSeek Harness 风格前端内存态会话管理（不落库、不存隐私信息）。 */
export function useAuthSession() {
  const isMock = computed(() => isMockEnabled());
  const avatarInitial = computed(() => [...displayName.value.trim()][0] ?? '喵');
  const modeLabel = computed(() => {
    if (authMode.value === 'token') return hasAccessToken.value ? '服务令牌已验证' : '免密直连会话';
    if (authMode.value === 'demo') return '本地演示账号';
    return isMock.value ? '本地演示模式' : '未登录';
  });

  function openLogin(tab?: AuthTab, hint = ''): void {
    activeTab.value = tab ?? (isMock.value ? 'demo' : 'token');
    statusHint.value = hint;
    modalOpen.value = true;
  }

  function closeLogin(): void {
    modalOpen.value = false;
    statusHint.value = '';
  }

  async function loginWithToken(rawToken: string): Promise<{ ok: boolean; error?: string }> {
    const trimmed = rawToken.trim();
    if (!trimmed) return { ok: false, error: '请输入部署者提供的访问令牌，或使用免密直连。' };
    try {
      setAccessToken(trimmed);
      if (!isMock.value) await getCategories();
      authenticated.value = true;
      authMode.value = 'token';
      displayName.value = '服务令牌会话';
      statusHint.value = '';
      modalOpen.value = false;
      return { ok: true };
    } catch (err: unknown) {
      setAccessToken('');
      authenticated.value = false;
      authMode.value = 'guest';
      return { ok: false, error: err instanceof Error ? err.message : '访问令牌校验失败，请核对。' };
    }
  }

  async function connectWithoutToken(): Promise<{ ok: boolean; error?: string }> {
    try {
      setAccessToken('');
      if (!isMock.value) await getCategories();
      authenticated.value = true;
      authMode.value = 'token';
      displayName.value = isMock.value ? '演示直连' : '免密直连会话';
      statusHint.value = '';
      modalOpen.value = false;
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: err instanceof Error ? err.message : '当前服务启用了访问鉴权，请填写访问令牌。' };
    }
  }

  function loginAsDemo(nickname: string): { ok: boolean; error?: string } {
    const clean = [...nickname.trim()].slice(0, 20).join('');
    if (!clean) return { ok: false, error: '请输入演示账号昵称。' };
    authenticated.value = true;
    authMode.value = 'demo';
    displayName.value = clean;
    statusHint.value = '';
    modalOpen.value = false;
    return { ok: true };
  }

  function logout(): void {
    setAccessToken('');
    authenticated.value = false;
    authMode.value = 'guest';
    displayName.value = isMock.value ? '演示访客' : '未验证会话';
    openLogin(isMock.value ? 'demo' : 'token', '已退出当前登录会话。');
  }

  return {
    modalOpen, activeTab, authenticated, authMode, displayName,
    avatarInitial, modeLabel, statusHint, isMock, hasAccessToken,
    getToken: getAccessToken, openLogin, closeLogin,
    loginWithToken, connectWithoutToken, loginAsDemo, logout,
  };
}
