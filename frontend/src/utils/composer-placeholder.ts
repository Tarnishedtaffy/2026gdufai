/** 默认的桌面端输入框占位文案。 */
export const DEFAULT_COMPOSER_PLACEHOLDER = '给其喵发消息：查账、看预算，或输入“中午吃饭花了 20 块”';
/** 窄屏使用的短占位文案，避免在 36px 高度内换行后被裁切。 */
export const NARROW_COMPOSER_PLACEHOLDER = '给其喵发消息…';

/**
 * 选择输入框占位文案：只有使用默认文案且处于窄屏时才替换，
 * 调用方显式传入的自定义文案（例如悬浮窗）保持原样。
 */
export function resolveComposerPlaceholder(placeholder: string, narrow: boolean): string {
  return narrow && placeholder === DEFAULT_COMPOSER_PLACEHOLDER ? NARROW_COMPOSER_PLACEHOLDER : placeholder;
}
