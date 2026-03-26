import { createStore } from 'jotai';
import {
  syncViewportWithBoundsAtom,
  viewportOffsetAtom,
} from '../../web/stores/viewportAtom';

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
});