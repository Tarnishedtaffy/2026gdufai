import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

/**
 * 判断当前是否为窄屏（<= 767px，与移动端媒体查询一致）。
 * 无 matchMedia 的环境（如测试渲染器）保持 false。
 */
export function useNarrowScreen(): { narrow: Ref<boolean> } {
  const narrow = ref(false);
  let mediaQuery: MediaQueryList | null = null;
  function onChange(ev: MediaQueryListEvent): void { narrow.value = ev.matches; }
  onMounted(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    mediaQuery = window.matchMedia('(max-width: 767px)');
    narrow.value = mediaQuery.matches;
    mediaQuery.addEventListener?.('change', onChange);
  });
  onBeforeUnmount(() => mediaQuery?.removeEventListener?.('change', onChange));
  return { narrow };
}
