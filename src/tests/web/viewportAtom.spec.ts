import { createStore } from 'jotai';
import {
  syncViewportWithBoundsAtom,
  viewportOffsetAtom,
} from '../../web/stores/viewportAtom';
import { cellSizeAtom } from '../../web/stores/circuitAtom';

describe('viewportAtom', () => {
  it('初期値として viewport offset は 0,0 を持つ', () => {
    const store = createStore();

    expect(store.get(viewportOffsetAtom)).toEqual({ x: 0, y: 0 });
  });

  it('bounds 初回同期では offset を変更しない', () => {
    const store = createStore();

    store.set(syncViewportWithBoundsAtom, { minX: 2, minY: 3 });

    expect(store.get(viewportOffsetAtom)).toEqual({ x: 0, y: 0 });
  });

  it('bounds 原点が変わったときは見た目の位置維持のため offset を補正する', () => {
    const store = createStore();

    store.set(syncViewportWithBoundsAtom, { minX: 0, minY: 0 });
    store.set(viewportOffsetAtom, { x: 120, y: 60 });
    store.set(syncViewportWithBoundsAtom, { minX: -1, minY: 2 });

    expect(store.get(viewportOffsetAtom)).toEqual({ x: 180, y: -60 });
  });

  it('cellSize が 60 以外のとき bounds 補正量は cellSize に基づく', () => {
    const store = createStore();

    store.set(cellSizeAtom, 100);
    store.set(syncViewportWithBoundsAtom, { minX: 0, minY: 0 });
    store.set(viewportOffsetAtom, { x: 100, y: 0 });
    // minX が 0 → -1 に変化: dx = (0 - (-1)) * 100 = 100
    store.set(syncViewportWithBoundsAtom, { minX: -1, minY: 0 });

    expect(store.get(viewportOffsetAtom)).toEqual({ x: 200, y: 0 });
  });
});