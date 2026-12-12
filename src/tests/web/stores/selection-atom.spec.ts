import { createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import {
  viewSelectedCellsAtom,
  selectionRectAtom,
  clipboardAtom,
} from '../../../web/stores/selectionAtom';
import type { ClipboardData } from '../../../web/services/circuitOperations';

describe('selectionAtom', () => {
  it('viewSelectedCellsAtom の初期値は空配列', () => {
    const store = createStore();
    expect(store.get(viewSelectedCellsAtom)).toEqual([]);
  });

  it('viewSelectedCellsAtom にセルを設定できる', () => {
    const store = createStore();
    store.set(viewSelectedCellsAtom, [
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ]);
    expect(store.get(viewSelectedCellsAtom)).toEqual([
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ]);
  });

  it('selectionRectAtom の初期値は null', () => {
    const store = createStore();
    expect(store.get(selectionRectAtom)).toBeNull();
  });

  it('selectionRectAtom にドラッグ矩形を設定できる', () => {
    const store = createStore();
    const rect = { startX: 10, startY: 20, currentX: 100, currentY: 200 };
    store.set(selectionRectAtom, rect);
    expect(store.get(selectionRectAtom)).toEqual(rect);
  });

  it('clipboardAtom の初期値は null', () => {
    const store = createStore();
    expect(store.get(clipboardAtom)).toBeNull();
  });

  it('clipboardAtom にクリップボードデータを設定できる', () => {
    const store = createStore();
    const data: ClipboardData = {
      cells: [{ x: 0, y: 0 }],
      wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
    };
    store.set(clipboardAtom, data);
    expect(store.get(clipboardAtom)).toEqual(data);
  });
});
