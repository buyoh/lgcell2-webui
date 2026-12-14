/** 利用者の設定の保存先。キーと文字列の組を読み書きする */
export interface PreferenceStorage {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

/**
 * ブラウザの localStorage に保存する。
 * プライベートモード・容量超過・Cookie の全面ブロックなどの例外は握りつぶす（設定が保存されないだけで、操作は続けられる）。
 *
 * バグ修正: 以前は既定引数で `window.localStorage` を参照しており、Cookie を全面ブロックした Chrome などでは
 * 参照自体が SecurityError を投げて、モジュールの読み込みでアプリ全体が起動しなかった。
 * 保存先は関数で受け取り、try の中で取り出す
 */
export function localPreferenceStorage(
  getStorage: () => Storage = () => window.localStorage
): PreferenceStorage {
  return {
    get(key) {
      try {
        return getStorage().getItem(key);
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        getStorage().setItem(key, value);
      } catch {
        // 保存できなくても続ける
      }
    },
  };
}
