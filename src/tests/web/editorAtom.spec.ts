import { createStore } from 'jotai';
import { editorModeAtom, selectedCellsAtom } from '../../web/stores/editorAtom';

describe('editorAtom', () => {
  describe('editorModeAtom', () => {
    it('初期値は view', () => {
      const store = createStore();
      expect(store.get(editorModeAtom)).toBe('view');
    });

    it('set で値が更新される', () => {
      const store = createStore();
      store.set(editorModeAtom, 'positive');
      expect(store.get(editorModeAtom)).toBe('positive');
    });

    it('全モードが設定できる', () => {
      const store = createStore();
      const modes = ['view', 'positive', 'negative', 'delete'] as const;
      for (const mode of modes) {
        store.set(editorModeAtom, mode);
        expect(store.get(editorModeAtom)).toBe(mode);
      }
    });
  });

  describe('selectedCellsAtom', () => {
    it('初期値は空配列', () => {
      const store = createStore();
      expect(store.get(selectedCellsAtom)).toEqual([]);
    });

    it('set でセルを追加できる', () => {
      const store = createStore();
      store.set(selectedCellsAtom, [{ x: 1, y: 2 }]);
      expect(store.get(selectedCellsAtom)).toEqual([{ x: 1, y: 2 }]);
    });

    it('set で複数セルを設定できる', () => {
      const store = createStore();
      store.set(selectedCellsAtom, [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ]);
      expect(store.get(selectedCellsAtom)).toHaveLength(2);
    });
  });
});
