import { atom } from 'jotai';
import type { CircuitJson } from 'lgcell2-core';
import { EDIT_LOCK_MESSAGES } from '../services/edit-lock-messages';
import { projectAtom } from './projectAtom';
import { editLockedAtom } from './simulation-atom';

/**
 * prev から next への変更が、シミュレータの入力を変えるか。consoles 以外のトップレベルのキーの値を参照で比べる。
 * プロジェクトは不変更新なので、変えていない部分は参照が同じ（setConsole は consoles だけを差し替える）。
 * core がフィールドを足しても、列挙の漏れで素通りしないよう、除くキー（consoles）だけを列挙する
 */
export function changesSimulationInput(
  prev: CircuitJson,
  next: CircuitJson
): boolean {
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  keys.delete('consoles');
  return [...keys].some(
    (k) => prev[k as keyof CircuitJson] !== next[k as keyof CircuitJson]
  );
}

/**
 * プロジェクトの編集の書き込み口。編集の操作は projectAtom に直接書かず、この atom を通す
 * （ESLint の no-restricted-syntax で直接の書き込みを禁じる）。
 * シミュレーション中（editLockedAtom）は、シミュレータの入力（consoles 以外）を変える書き込みを拒否する。
 * コンソールの配置はシミュレータの入力ではない（描画は参照先を project から解決する）ので通す。
 * 書いたら（変化がない場合を含む）null、拒否したら理由（EDIT_LOCK_MESSAGES.simulation）を返す。
 * 呼び出し元は理由が返ったら、それを利用者に出し、後続の書き込み（タブ・選択の追従）をしない
 */
export const editProjectAtom = atom(
  null,
  (
    get,
    set,
    update: CircuitJson | ((prev: CircuitJson) => CircuitJson)
  ): string | null => {
    const prev = get(projectAtom);
    const next = typeof update === 'function' ? update(prev) : update;
    if (next === prev) return null;
    if (get(editLockedAtom) && changesSimulationInput(prev, next)) {
      return EDIT_LOCK_MESSAGES.simulation;
    }
    set(projectAtom, next);
    return null;
  }
);
