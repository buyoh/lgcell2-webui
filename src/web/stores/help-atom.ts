import { atom } from 'jotai';

/** 操作方法（ヘルプ）のダイアログを開いているか。ヘッダーのボタンとグリッドの `?` キーで共有する */
export const helpOpenAtom = atom(false);
