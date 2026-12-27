import { atom } from 'jotai';
import type { CircuitJson } from 'lgcell2-core';
import { defaultProject, projectAtom } from './projectAtom';

/** いまのプロジェクトの出どころ。保存の既定名とヘッダーの表示に使う */
export type ProjectSource =
  | { kind: 'new' }
  /** 拡張子を除いたファイル名 */
  | { kind: 'file'; name: string }
  /** ブラウザ保存の名前 */
  | { kind: 'browser'; name: string }
  | { kind: 'sample'; id: string; title: string };

/** いまのプロジェクトの出どころ */
export const projectSourceAtom = atom<ProjectSource>({ kind: 'new' });

/**
 * 最後に開いた・保存した時点の projectAtom の値（参照）。初期値は projectAtom と同じ defaultProject の参照
 * （createStore() を直接使う既存のテストでも「変更なし」から始まる）
 */
export const savedProjectAtom = atom<CircuitJson>(defaultProject);

/**
 * 未保存の変更があるか。projectAtom は不変更新なので、参照が変わったら変更とみなす。
 * 編集して元に戻した場合・同じ内容を書いた場合も「変更あり」になる（害は確認ダイアログが 1 回余計に出ることだけなので許容する）
 */
export const isDirtyAtom = atom(
  (get) => get(projectAtom) !== get(savedProjectAtom)
);

/** 保存したことを記録する（savedProjectAtom を現在の値にし、出どころを更新する） */
export const markSavedAtom = atom(null, (get, set, source: ProjectSource) => {
  set(savedProjectAtom, get(projectAtom));
  set(projectSourceAtom, source);
});

/** ヘッダーに出す名前。new → 「無題」、sample → 題名 */
export function projectDisplayName(source: ProjectSource): string {
  switch (source.kind) {
    case 'new':
      return '無題';
    case 'sample':
      return source.title;
    case 'file':
    case 'browser':
      return source.name;
  }
}

/** 保存の既定名。new → 'untitled'、sample → id、file / browser → name */
export function defaultSaveName(source: ProjectSource): string {
  switch (source.kind) {
    case 'new':
      return 'untitled';
    case 'sample':
      return source.id;
    case 'file':
    case 'browser':
      return source.name;
  }
}
