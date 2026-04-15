import { createStore } from 'jotai';
import {
  cellSizeAtom,
  syncViewportWithBoundsAtom,
  viewportOffsetAtom,
} from '../../web/stores/viewportAtom';
import { panelsAtom, activePanelIdAtom } from '../../web/stores/panelAtom';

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

    it('範囲内の各種サイズを設定できる', () => {
      const store = createStore();
      for (const size of [16, 60, 128, 256]) {
        store.set(cellSizeAtom, size);
        expect(store.get(cellSizeAtom)).toBe(size);
      }
    });
  });
});
