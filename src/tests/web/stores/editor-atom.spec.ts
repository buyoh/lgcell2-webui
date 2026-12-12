import { createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import { editorModeAtom } from '../../../web/stores/editorAtom';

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
});
