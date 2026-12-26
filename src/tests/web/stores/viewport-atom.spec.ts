import { createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import { asCircuitPanel } from '../fixtures/panels';
import {
  cellSizeAtom,
  viewportOffsetAtom,
} from '../../../web/stores/viewportAtom';
import { panelsAtom, activePanelIdAtom } from '../../../web/stores/panelAtom';

function activePanel(store: ReturnType<typeof createStore>) {
  const activeId = store.get(activePanelIdAtom);
  return store.get(panelsAtom).find((p) => p.id === activeId)!;
}

describe('viewportAtom', () => {
  it('set でアクティブパネルの viewportOffset が更新される', () => {
    const store = createStore();
    store.set(viewportOffsetAtom, { x: 50, y: 75 });
    expect(store.get(viewportOffsetAtom)).toEqual({ x: 50, y: 75 });
    expect(asCircuitPanel(activePanel(store)).viewportOffset).toEqual({
      x: 50,
      y: 75,
    });
  });

  it('タブ 0 件時に get してもクラッシュしない', () => {
    const store = createStore();
    store.set(activePanelIdAtom, null);
    expect(store.get(viewportOffsetAtom)).toEqual({ x: 0, y: 0 });
  });

  it('タブ 0 件時に set しても（関数 update でも）例外が発生しない', () => {
    const store = createStore();
    store.set(activePanelIdAtom, null);
    expect(() => store.set(viewportOffsetAtom, { x: 10, y: 20 })).not.toThrow();
    expect(() =>
      store.set(viewportOffsetAtom, (prev) => ({
        x: prev.x + 1,
        y: prev.y + 1,
      }))
    ).not.toThrow();
  });

  describe('cellSizeAtom', () => {
    it('set でアクティブパネルの cellSize が更新される', () => {
      const store = createStore();
      store.set(cellSizeAtom, 120);
      expect(store.get(cellSizeAtom)).toBe(120);
      expect(asCircuitPanel(activePanel(store)).cellSize).toBe(120);
    });

    it('NaN を set しても cellSize は変わらない（Size 入力を空にしたときのバグの再現）', () => {
      const store = createStore();
      store.set(cellSizeAtom, 120);
      store.set(cellSizeAtom, NaN);
      expect(store.get(cellSizeAtom)).toBe(120);
    });

    it('範囲外の値は範囲内に収められる', () => {
      const store = createStore();
      store.set(cellSizeAtom, 1);
      expect(store.get(cellSizeAtom)).toBe(16);
      store.set(cellSizeAtom, 1000);
      expect(store.get(cellSizeAtom)).toBe(256);
    });
  });
});
