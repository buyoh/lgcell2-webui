import { atom } from 'jotai';
import type { ClipboardData, PanelId, Pos } from '../types/circuit';

/** 浮かせている貼り付け（確定するまで回路に書き込まない）。浮かせ始めたパネルにだけ描く */
export interface PasteSession {
  panelId: PanelId;
  /** 開始時のクリップボード（置き換えられるだけで中身は変わらないので参照で持つ） */
  clipboard: ClipboardData;
  /** クリップボードの左上（外接矩形の左上）を置くセル */
  anchor: Pos;
  /** 開始ごとに変わる番号。移動では変わらない（開始したときだけグリッドにフォーカスするため） */
  startId: number;
}

/**
 * 浮かせている貼り付け。浮かせられるのはアクティブなパネル 1 つだけで、
 * 開始はコンテナ（メニュー）から、表示・移動はパネルから行うため、1 つの atom に置く
 */
export const pasteSessionAtom = atom<PasteSession | null>(null);

/**
 * 浮かせているパネル（なければ null）。移動のたびに変わらないので、取り消しの監視はこちらを購読する
 * （CircuitContainer 全体を、浮いた内容の移動ごとに描き直さない）
 */
export const pasteSessionPanelIdAtom = atom(
  (get) => get(pasteSessionAtom)?.panelId ?? null
);
