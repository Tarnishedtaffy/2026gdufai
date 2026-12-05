import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { allNodes, dispatch, mountUi, visibleText } from './test-support/app-renderer';
import ChatSidebar from './src/components/chat/ChatSidebar.vue';
import {
  DEFAULT_COMPOSER_PLACEHOLDER,
  NARROW_COMPOSER_PLACEHOLDER,
  resolveComposerPlaceholder,
} from './src/utils/composer-placeholder';

describe('移动端真机复审修复（#153）', () => {
  it('默认占位文案在窄屏替换为短文案，自定义文案不受影响', () => {
    expect(resolveComposerPlaceholder(DEFAULT_COMPOSER_PLACEHOLDER, true)).toBe(NARROW_COMPOSER_PLACEHOLDER);
    expect(resolveComposerPlaceholder(DEFAULT_COMPOSER_PLACEHOLDER, false)).toBe(DEFAULT_COMPOSER_PLACEHOLDER);
    expect(resolveComposerPlaceholder('提问账单、预算或传小票', true)).toBe('提问账单、预算或传小票');
  });

  it('移动抽屉打开时，折叠按钮改为关闭抽屉且有可访问名称', async () => {
    const onCloseMobile = vi.fn();
    const onToggleCollapse = vi.fn();
    const mounted = mountUi(ChatSidebar, {
      collapsed: false,
      mobileOpen: true,
      motionPaused: false,
      sessions: [],
      activeSessionId: '',
      onCloseMobile,
      onToggleCollapse,
    });
    try {
      const closeBtn = allNodes(mounted.root).find(
        n => n.kind === 'button' && String(n.props['aria-label'] ?? '') === '关闭侧边栏',
      )!;
      expect(closeBtn).toBeDefined();
      await dispatch(closeBtn, 'click');
      expect(onCloseMobile).toHaveBeenCalledTimes(1);
      expect(onToggleCollapse).not.toHaveBeenCalled();
    } finally {
      mounted.unmount();
    }
  });

  it('移动端触控目标与占位文案的样式约束已写入组件', () => {
    const composer = readFileSync(join(process.cwd(), 'src/components/chat/ChatComposer.vue'), 'utf8');
    expect(composer).toMatch(/@media \(max-width: 767px\)\s*\{[^}]*\.icon-btn, \.send-circle \{ width: 44px; height: 44px; \}/s);
    const floatWindow = readFileSync(join(process.cwd(), 'src/components/AssistantFloatWindow.vue'), 'utf8');
    expect(floatWindow).toMatch(/@media \(max-width: 767px\)\s*\{[^}]*\.win-btn \{ min-height: 40px/s);
    const indexHtml = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
    expect(indexHtml).toContain('rel="icon"');
  });

  it('统计页隐藏悬浮球，其他路由仍保留入口', async () => {
    const { mountApp } = await import('./test-support/app-renderer');
    const stats = await mountApp('/stats');
    try {
      expect(allNodes(stats.root).some(n => n.kind === 'button' && visibleText(n).includes('AI 对话'))).toBe(false);
    } finally {
      stats.unmount();
    }
    const budget = await mountApp('/budget');
    try {
      expect(allNodes(budget.root).some(n => n.kind === 'button' && visibleText(n).includes('AI 对话'))).toBe(true);
    } finally {
      budget.unmount();
    }
  });
});
