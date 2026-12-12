import { createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import {
  cellSizeAtom,
  viewportOffsetAtom,
} from '../../../web/stores/viewportAtom';
import { panelsAtom, activePanelIdAtom } from '../../../web/stores/panelAtom';

describe('viewportAtom', () => {
  it('初期値として viewport offset は 0,0 を持つ', () => {
    const store = createStore();

    expect(store.get(viewportOffsetAtom)).toEqual({ x: 0, y: 0 });
  });

  it('set で viewportOffset が更新される', () => {
    const store = createStore();
    store.set(viewportOffsetAtom, { x: 100, y: 200 });
    expect(store.get(viewportOffsetAtom)).toEqual({ x: 100, y: 200 });
  });

  it('アクティブパネルの viewportOffset が更新される', () => {
    const store = createStore();
    store.set(viewportOffsetAtom, { x: 50, y: 75 });
    const panels = store.get(panelsAtom);
    const activeId = store.get(activePanelIdAtom);
    const activePanel = panels.find((p) => p.id === activeId)!;
    expect(activePanel.viewportOffset).toEqual({ x: 50, y: 75 });
  });

  it('タブ 0 件時に get してもクラッシュしない', () => {
    const store = createStore();
    store.set(activePanelIdAtom, null);
    expect(store.get(viewportOffsetAtom)).toEqual({ x: 0, y: 0 });
  });

  it('タブ 0 件時に set しても例外が発生しない', () => {
    const store = createStore();
    store.set(activePanelIdAtom, null);
    expect(() => store.set(viewportOffsetAtom, { x: 10, y: 20 })).not.toThrow();
  });

  it('タブ 0 件時に関数 update で set しても例外が発生しない', () => {
    const store = createStore();
    store.set(activePanelIdAtom, null);
    expect(() =>
      store.set(viewportOffsetAtom, (prev) => ({
        x: prev.x + 1,
        y: prev.y + 1,
      }))
    ).not.toThrow();
  });

  describe('cellSizeAtom', () => {
    it('初期値は 60', () => {
      const store = createStore();
      expect(store.get(cellSizeAtom)).toBe(60);
    });

    it('set で値が更新される', () => {
      const store = createStore();
      store.set(cellSizeAtom, 120);
      expect(store.get(cellSizeAtom)).toBe(120);
    });

    it('アクティブパネルの cellSize が更新される', () => {
      const store = createStore();
      store.set(cellSizeAtom, 120);
      const panels = store.get(panelsAtom);
      const activeId = store.get(activePanelIdAtom);
      const activePanel = panels.find((p) => p.id === activeId)!;
      expect(activePanel.cellSize).toBe(120);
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

    it('範囲内の各種サイズを設定できる', () => {
      const store = createStore();
      for (const size of [16, 60, 128, 256]) {
        store.set(cellSizeAtom, size);
        expect(store.get(cellSizeAtom)).toBe(size);
      }
    });
  });
});
