import { createStore, type PrimitiveAtom } from 'jotai';
import type { CircuitJson } from 'lgcell2-core';
import { keymapPresetIdAtom } from './keymap-atom';
import { clipboardAtom } from './selectionAtom';
import { projectAtom } from './projectAtom';
import {
  projectOpenNoticeAtom,
  projectSourceAtom,
  savedProjectAtom,
  type ProjectSource,
} from './project-file-atom';

type Store = ReturnType<typeof createStore>;

/** createProjectStore の入力 */
export interface ProjectStoreInit {
  project: CircuitJson;
  source: ProjectSource;
  /**
   * 出どころの内容（savedProjectAtom に入れる）。省略すると project。
   * 読み込み時に付け直した（project と別の参照を渡した）ら「変更あり」で開く
   */
  savedProject?: CircuitJson;
  /** 開いた直後に出す通知（読み込み時の付け直しなど）。省略すると null */
  notice?: string | null;
  /** 差し替え前の store。持ち越す atom の値を読む（初回は undefined） */
  previous?: Store;
}

/** atom の値を前の store から新しい store へ写す関数を作る */
function carry<T>(a: PrimitiveAtom<T>): (from: Store, to: Store) => void {
  return (from, to) => to.set(a, from.get(a));
}

/**
 * 差し替えで持ち越す atom。ここに列挙したものだけが残り、ほかは（ヘルプの開閉を含め）初期値に戻る。
 * - keymapPresetIdAtom: 利用者の設定。保存先が使えない環境でも選んだプリセットを失わないよう、保存先から読み直さず写す
 * - clipboardAtom: 中身はワイヤとセルだけ（定義を参照しない）なので、別のプロジェクトにも貼り付けられる
 */
const CARRY_OVER: readonly ((from: Store, to: Store) => void)[] = [
  carry(keymapPresetIdAtom),
  carry(clipboardAtom),
];

/**
 * プロジェクト 1 つ分の store を作る。プロジェクトと保存状態を入れ、
 * 差し替えでは CARRY_OVER の atom を前の store から写す。設定の読み込みはしない（stores が hooks に依存しないように）
 */
export function createProjectStore(init: ProjectStoreInit): Store {
  const store = createStore();
  store.set(projectAtom, init.project);
  store.set(savedProjectAtom, init.savedProject ?? init.project);
  store.set(projectSourceAtom, init.source);
  store.set(projectOpenNoticeAtom, init.notice ?? null);
  const previous = init.previous;
  if (previous) {
    for (const copy of CARRY_OVER) copy(previous, store);
  }
  return store;
}
