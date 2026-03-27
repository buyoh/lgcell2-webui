import { atom } from 'jotai';

export interface ViewportOffset {
  x: number;
  y: number;
}

/** ビューポートのスクロール位置 */
export const viewportOffsetAtom = atom<ViewportOffset>({ x: 0, y: 0 });