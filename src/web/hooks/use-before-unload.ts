import { useEffect } from 'react';

/**
 * active の間だけ、ページを離れるときにブラウザの確認を出させる（文言はブラウザ固定）。
 * 古い Safari / Chromium のために returnValue も設定する
 */
export function useBeforeUnload(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [active]);
}
