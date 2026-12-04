import { afterEach, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import { getAccessToken, setAccessToken } from './src/api/access-token';
import { resetAuthSessionForTest, useAuthSession } from './src/composables/useAuthSession';
import { useChatAutoScroll } from './src/composables/useChatAutoScroll';
import { allNodes, dispatch, findNode, mountApp, visibleText } from './test-support/app-renderer';

afterEach(() => {
  resetAuthSessionForTest();
  setAccessToken('');
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('DeepSeek Harness 支持 /?auth=login 唤起、Token 校验（200 放行 / 401 退回）及演示账号切换', async () => {
  vi.stubEnv('VITE_USE_MOCK', 'false');
  vi.stubGlobal('document', { activeElement: null });
  const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const auth = new Headers(init?.headers).get('Authorization');
    if (auth === 'Bearer good-token') return Response.json([]);
    return Response.json({ error: { code: 'UNAUTHORIZED', message: '无效令牌' } }, { status: 401 });
  });
  vi.stubGlobal('fetch', fetcher);

  const mounted = await mountApp('/?auth=login');
  try {
    const form = findNode(mounted.root, 'api-access-form');
    const tokenInput = findNode(mounted.root, 'api-access-token');

    await dispatch(tokenInput, 'input', 'bad-token');
    await dispatch(form, 'submit');
    await new Promise(r => setTimeout(r, 0));
    await nextTick();
    expect(getAccessToken()).toBe('');
    expect(visibleText(mounted.root)).toContain('无效令牌');

    await dispatch(tokenInput, 'input', 'good-token');
    await dispatch(form, 'submit');
    await new Promise(r => setTimeout(r, 0));
    await nextTick();
    expect(getAccessToken()).toBe('good-token');
    expect(useAuthSession().authenticated.value).toBe(true);

    // 切换本地演示账号与退出登录
    const auth = useAuthSession();
    auth.openLogin('demo');
    await nextTick();
    const nickInput = findNode(mounted.root, 'harness-demo-nick');
    await dispatch(nickInput, 'input', '星空测试员');
    const demoForm = allNodes(mounted.root).find(n => n.kind === 'form' && allNodes(n).some(c => c.props.id === 'harness-demo-nick'))!;
    await dispatch(demoForm, 'submit');
    expect(auth.displayName.value).toBe('星空测试员');

    auth.logout();
    expect(getAccessToken()).toBe('');
    expect(auth.authenticated.value).toBe(false);
    expect(auth.modalOpen.value).toBe(true);
  } finally {
    mounted.unmount();
  }
});

it('AI 对话：Mock 模式输入“中午吃饭花了 20 块”生成内联可编辑草稿，附件上传可触发识别', async () => {
  vi.stubEnv('VITE_USE_MOCK', 'true');
  const mounted = await mountApp('/');
  try {
    const input = findNode(mounted.root, 'home-assistant-input');
    const form = allNodes(mounted.root).find(n => n.kind === 'form' && allNodes(n).some(c => c.props.id === 'home-assistant-input'))!;
    await dispatch(input, 'input', '中午吃饭花了 20 块');
    await dispatch(form, 'submit');
    await new Promise(r => setTimeout(r, 0));
    await nextTick();

    const text = visibleText(mounted.root);
    expect(text).toContain('已为你解析出 1 条待确认草稿');
    expect(text).toContain('确认入库');
    expect(text).toContain('前往智能记账核对并提交');

    const fileInput = allNodes(mounted.root).find(n => n.kind === 'input' && n.props.type === 'file')!;
    const receiptFile = new File(['mock'], 'lunch.png', { type: 'image/png' });
    Object.assign(fileInput, { files: [receiptFile] });
    await dispatch(fileInput, 'change');
    expect(visibleText(mounted.root)).toContain('lunch.png');
    await dispatch(form, 'submit');
    await new Promise(r => setTimeout(r, 0));
    await nextTick();
    expect(visibleText(mounted.root)).toContain('lunch.png');
  } finally {
    mounted.unmount();
  }
});

it('useChatAutoScroll 支持自动滚底、悬浮窗收起保持浏览位置，且有新消息时直达底部', async () => {
  const el = { scrollTop: 0, scrollHeight: 1000, clientHeight: 300 } as unknown as HTMLElement;
  const elRef = ref<HTMLElement | null>(el);
  const scroller = useChatAutoScroll(elRef);

  await scroller.scrollToBottom(true);
  expect(el.scrollTop).toBe(1000);

  // 用户上翻历史（非底部）后收起
  el.scrollTop = 240;
  scroller.onScroll();
  expect(scroller.isAtBottom.value).toBe(false);
  expect(scroller.showScrollBottom.value).toBe(true);
  scroller.captureScrollState();

  // 无新消息展开：恢复到 240
  el.scrollTop = 0;
  await scroller.restoreScrollState(false);
  expect(el.scrollTop).toBe(240);

  // 有新消息展开：直达底部
  await scroller.restoreScrollState(true);
  expect(el.scrollTop).toBe(1000);
});
