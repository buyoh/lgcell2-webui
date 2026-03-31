import { createStore } from 'jotai';
import {
  activePanelAtom,
  activePanelIdAtom,
  createDefaultPanel,
  createPanel,
  panelAtomsAtom,
  panelsAtom,
  removePanel,
  renamePanel,
} from '../../web/stores/panelAtom';
import type { PanelState } from '../../web/types/circuit';

/** テスト用の固定 ID ジェネレータ */
function fixedIdGenerator(id: string): () => string {
  return () => id;
}

describe('panelAtom', () => {
  describe('createDefaultPanel', () => {
    it('デフォルトパネルが正しい初期値を持つ', () => {
      const panel = createDefaultPanel(fixedIdGenerator('test-id'));
      expect(panel.id).toBe('test-id');
      expect(panel.title).toBe('Circuit 1');
      expect(panel.viewportOffset).toEqual({ x: 0, y: 0 });
      expect(panel.cellSize).toBe(60);
      expect(panel.circuitInput).toBeDefined();
    });
  });

  describe('createPanel', () => {
    it('新しいパネルを追加し、次の番号のタイトルを生成する', () => {
      const initial: PanelState[] = [
        createDefaultPanel(fixedIdGenerator('p1')),
      ];
      const { panels, newId } = createPanel(initial, fixedIdGenerator('p2'));
      expect(panels).toHaveLength(2);
      expect(newId).toBe('p2');
      expect(panels[1].title).toBe('Circuit 2');
    });

    it('既存に Circuit 3 がある場合、Circuit 4 が生成される', () => {
      const existing: PanelState[] = [
        { ...createDefaultPanel(fixedIdGenerator('p1')), title: 'Circuit 1' },
        { ...createDefaultPanel(fixedIdGenerator('p3')), title: 'Circuit 3' },
      ];
      const { panels } = createPanel(existing, fixedIdGenerator('p4'));
      expect(panels[2].title).toBe('Circuit 4');
    });
  });

  describe('removePanel', () => {
    it('パネルを削除できる', () => {
      const panels: PanelState[] = [
        createDefaultPanel(fixedIdGenerator('p1')),
        { ...createDefaultPanel(fixedIdGenerator('p2')), title: 'Circuit 2' },
      ];
      const result = removePanel(panels, 'p1');
      expect(result).not.toBeNull();
      expect(result).toHaveLength(1);
      expect(result![0].id).toBe('p2');
    });

    it('最後の1つは削除できない（null を返す）', () => {
      const panels: PanelState[] = [
        createDefaultPanel(fixedIdGenerator('p1')),
      ];
      const result = removePanel(panels, 'p1');
      expect(result).toBeNull();
    });
  });

  describe('renamePanel', () => {
    it('パネルのタイトルを変更できる', () => {
      const panels: PanelState[] = [
        createDefaultPanel(fixedIdGenerator('p1')),
      ];
      const result = renamePanel(panels, 'p1', 'My Circuit');
      expect(result[0].title).toBe('My Circuit');
    });

    it('存在しない ID では変更されない', () => {
      const panels: PanelState[] = [
        createDefaultPanel(fixedIdGenerator('p1')),
      ];
      const result = renamePanel(panels, 'nonexistent', 'New Title');
      expect(result[0].title).toBe('Circuit 1');
    });
  });

  describe('panelsAtom / activePanelIdAtom', () => {
    it('初期状態で1つのパネルが存在する', () => {
      const store = createStore();
      const panels = store.get(panelsAtom);
      expect(panels).toHaveLength(1);
    });

    it('activePanelIdAtom の初期値は最初のパネルの ID', () => {
      const store = createStore();
      const panels = store.get(panelsAtom);
      const activeId = store.get(activePanelIdAtom);
      expect(activeId).toBe(panels[0].id);
    });

    it('panelAtomsAtom は panelsAtom と同じ数の要素を持つ', () => {
      const store = createStore();
      const panelAtoms = store.get(panelAtomsAtom);
      const panels = store.get(panelsAtom);
      expect(panelAtoms).toHaveLength(panels.length);
    });
  });

  describe('activePanelAtom', () => {
    it('アクティブパネルの Atom を返す', () => {
      const store = createStore();
      const panelAtom = store.get(activePanelAtom);
      const panel = store.get(panelAtom);
      const activeId = store.get(activePanelIdAtom);
      expect(panel.id).toBe(activeId);
    });

    it('activePanelIdAtom を変更すると別のパネルが返る', () => {
      const store = createStore();
      const panels = store.get(panelsAtom);
      const { panels: newPanels, newId } = createPanel(panels, fixedIdGenerator('new-panel'));
      store.set(panelsAtom, newPanels);
      store.set(activePanelIdAtom, newId);

      const panelAtom = store.get(activePanelAtom);
      const panel = store.get(panelAtom);
      expect(panel.id).toBe('new-panel');
    });

    it('splitAtom 経由でパネル状態を書き換えられる', () => {
      const store = createStore();
      const panelAtom = store.get(activePanelAtom);
      store.set(panelAtom, (prev) => ({ ...prev, cellSize: 120 }));

      const updated = store.get(panelAtom);
      expect(updated.cellSize).toBe(120);
    });
  });
});
