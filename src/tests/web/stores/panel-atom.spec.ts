import { createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import {
  activePanelAtom,
  activePanelIdAtom,
  createDefaultPanel,
  openCircuitTab,
  closeTab,
  panelAtomsAtom,
  panelsAtom,
  renameCircuitRefInPanels,
  openInstanceTab,
  renameInstanceInPanels,
  isReadOnlyPanel,
} from '../../../web/stores/panelAtom';
import { MAIN_CIRCUIT_REF } from '../../../web/types/circuit';
import type { PanelState, CircuitRef } from '../../../web/types/circuit';

/** テスト用の固定 ID ジェネレータ */
function fixedIdGenerator(id: string): () => string {
  return () => id;
}

describe('panelAtom', () => {
  describe('createDefaultPanel', () => {
    it('デフォルトパネルが正しい初期値を持つ', () => {
      const panel = createDefaultPanel(fixedIdGenerator('test-id'));
      expect(panel.id).toBe('test-id');
      expect(panel.circuitRef).toEqual({ main: true });
      expect(panel.viewportOffset).toEqual({ x: 0, y: 0 });
      expect(panel.cellSize).toBe(60);
    });
  });

  describe('openCircuitTab', () => {
    it('新しいタブを開ける', () => {
      const initial: PanelState[] = [
        createDefaultPanel(fixedIdGenerator('p1')),
      ];
      const subRef: CircuitRef = { main: false, id: 'inv' };
      const { panels, panelId } = openCircuitTab(
        initial,
        subRef,
        fixedIdGenerator('p2')
      );
      expect(panels).toHaveLength(2);
      expect(panelId).toBe('p2');
      expect(panels[1].circuitRef).toEqual({ main: false, id: 'inv' });
    });

    it('既に同じ回路が開いている場合はそのIDを返す', () => {
      const initial: PanelState[] = [
        createDefaultPanel(fixedIdGenerator('p1')),
      ];
      const { panels, panelId } = openCircuitTab(initial, MAIN_CIRCUIT_REF);
      expect(panels).toHaveLength(1);
      expect(panelId).toBe('p1');
    });

    it('Main と同名のサブ回路は別のタブとして開ける', () => {
      const initial: PanelState[] = [
        createDefaultPanel(fixedIdGenerator('p1')),
      ];
      const subRef: CircuitRef = { main: false, id: 'Main' };
      const { panels, panelId } = openCircuitTab(
        initial,
        subRef,
        fixedIdGenerator('p2')
      );
      expect(panels).toHaveLength(2);
      expect(panelId).toBe('p2');
    });

    it('空のパネル一覧にタブを追加できる', () => {
      const { panels, panelId } = openCircuitTab(
        [],
        MAIN_CIRCUIT_REF,
        fixedIdGenerator('p1')
      );
      expect(panels).toHaveLength(1);
      expect(panelId).toBe('p1');
    });
  });

  describe('closeTab', () => {
    it('タブを閉じられる', () => {
      const panels: PanelState[] = [
        createDefaultPanel(fixedIdGenerator('p1')),
        {
          ...createDefaultPanel(fixedIdGenerator('p2')),
          circuitRef: { main: false, id: 'inv' },
        },
      ];
      const result = closeTab(panels, 'p1');
      expect(result).not.toBeNull();
      expect(result).toHaveLength(1);
      expect(result![0].id).toBe('p2');
    });

    it('最後の1つも閉じられる（タブ0個を許容）', () => {
      const panels: PanelState[] = [createDefaultPanel(fixedIdGenerator('p1'))];
      const result = closeTab(panels, 'p1');
      expect(result).not.toBeNull();
      expect(result).toHaveLength(0);
    });

    it('存在しないIDの場合はnullを返す', () => {
      const panels: PanelState[] = [createDefaultPanel(fixedIdGenerator('p1'))];
      const result = closeTab(panels, 'nonexistent');
      expect(result).toBeNull();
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
      expect(panelAtom).toBeDefined();
      const panel = store.get(panelAtom!);
      const activeId = store.get(activePanelIdAtom);
      expect(panel.id).toBe(activeId);
    });

    it('activePanelIdAtom が null の場合 undefined を返す', () => {
      const store = createStore();
      store.set(activePanelIdAtom, null);
      const panelAtom = store.get(activePanelAtom);
      expect(panelAtom).toBeUndefined();
    });

    it('activePanelIdAtom を変更すると別のパネルが返る', () => {
      const store = createStore();
      const panels = store.get(panelsAtom);
      const subRef: CircuitRef = { main: false, id: 'inv' };
      const { panels: newPanels, panelId } = openCircuitTab(
        panels,
        subRef,
        fixedIdGenerator('new-panel')
      );
      store.set(panelsAtom, newPanels);
      store.set(activePanelIdAtom, panelId);

      const panelAtom = store.get(activePanelAtom);
      expect(panelAtom).toBeDefined();
      const panel = store.get(panelAtom!);
      expect(panel.id).toBe('new-panel');
    });

    it('splitAtom 経由でパネル状態を書き換えられる', () => {
      const store = createStore();
      const panelAtom = store.get(activePanelAtom);
      expect(panelAtom).toBeDefined();
      store.set(panelAtom!, (prev) => ({ ...prev, cellSize: 120 }));

      const updated = store.get(panelAtom!);
      expect(updated.cellSize).toBe(120);
    });
  });

  describe('renameCircuitRefInPanels', () => {
    it('from の定義を指すタブだけ circuitRef を to にする', () => {
      const panels: PanelState[] = [
        createDefaultPanel(() => 'main'),
        {
          ...createDefaultPanel(() => 'a'),
          circuitRef: { main: false, id: 'a' },
        },
        {
          ...createDefaultPanel(() => 'b'),
          circuitRef: { main: false, id: 'b' },
        },
      ];
      const result = renameCircuitRefInPanels(panels, 'a', 'z');
      expect(result.map((p) => p.circuitRef)).toEqual([
        { main: true },
        { main: false, id: 'z' },
        { main: false, id: 'b' },
      ]);
      expect(result[0]).toBe(panels[0]);
      expect(renameCircuitRefInPanels(panels, 'none', 'z')).toBe(panels);
    });
  });

  describe('インスタンスタブ', () => {
    const ids = () => {
      let n = 0;
      return () => `id${n++}`;
    };

    it('openInstanceTab は同じパスのタブを返し、違うパスなら新しいタブを開く', () => {
      const gen = ids();
      const first = openInstanceTab([], 'ha', ['adder0', 'ha1'], gen);
      expect(first.panels[0]).toMatchObject({
        circuitRef: { main: false, id: 'ha' },
        instancePath: ['adder0', 'ha1'],
      });
      expect(isReadOnlyPanel(first.panels[0])).toBe(true);
      const same = openInstanceTab(first.panels, 'ha', ['adder0', 'ha1'], gen);
      expect(same.panels).toBe(first.panels);
      expect(same.panelId).toBe(first.panelId);
      const other = openInstanceTab(first.panels, 'ha', ['adder0', 'ha0'], gen);
      expect(other.panels).toHaveLength(2);
    });

    it('パスが同じでも、別の定義を指すようになった古いタブは同一視しない', () => {
      const gen = ids();
      const first = openInstanceTab([], 'x', ['a0'], gen);
      const reopened = openInstanceTab(first.panels, 'y', ['a0'], gen);
      expect(reopened.panels).toHaveLength(2);
      expect(reopened.panels[1].circuitRef).toEqual({ main: false, id: 'y' });
    });

    it('openCircuitTab は同じ定義のインスタンスタブを編集タブと同一視しない', () => {
      const gen = ids();
      const { panels } = openInstanceTab([], 'ha', ['ha0'], gen);
      const opened = openCircuitTab(panels, { main: false, id: 'ha' }, gen);
      expect(opened.panels).toHaveLength(2);
      expect(opened.panels[1].instancePath).toBeNull();
      expect(isReadOnlyPanel(opened.panels[1])).toBe(false);
    });

    it('renameInstanceInPanels は、改名したモジュールを通る段だけを書き換える', () => {
      const project = {
        wires: [],
        modules: [{ name: 'adder0', def: 'adder', in: [], out: [] }],
        defs: {
          adder: {
            wires: [],
            in: [],
            out: [],
            modules: [{ name: 'ha1', def: 'ha', in: [], out: [] }],
          },
          ha: { wires: [], in: [], out: [] },
        },
      } as const;
      const gen = ids();
      let panels = openInstanceTab([], 'ha', ['adder0', 'ha1'], gen).panels;
      panels = openInstanceTab(panels, 'adder', ['adder0'], gen).panels;
      const host = { main: false, id: 'adder' } as const;
      const result = renameInstanceInPanels(
        panels,
        structuredClone(project) as never,
        host,
        'ha1',
        'half'
      );
      expect(result.map((p) => p.instancePath)).toEqual([
        ['adder0', 'half'],
        ['adder0'],
      ]);
      // Main の ha1 という名前のモジュールではないので、Main を host にした改名では変わらない
      expect(
        renameInstanceInPanels(
          panels,
          structuredClone(project) as never,
          { main: true },
          'ha1',
          'x'
        )
      ).toBe(panels);
    });
  });
});
