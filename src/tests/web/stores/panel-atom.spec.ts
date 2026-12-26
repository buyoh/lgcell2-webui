import { createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import { asCircuitPanel } from '../fixtures/panels';
import {
  activePanelAtom,
  activePanelIdAtom,
  createDefaultPanel,
  openCircuitTab,
  closeTab,
  panelsAtom,
  renameCircuitRefInPanels,
  openInstanceTab,
  renameInstanceInPanels,
  isReadOnlyPanel,
  openConsoleTab,
  closeConsoleTabs,
} from '../../../web/stores/panelAtom';
import { MAIN_CIRCUIT_REF } from '../../../web/types/circuit';
import type { PanelState, CircuitRef } from '../../../web/types/circuit';

describe('panelAtom', () => {
  describe('openCircuitTab', () => {
    it('新しいタブを開ける', () => {
      const initial: PanelState[] = [createDefaultPanel(() => 'p1')];
      const subRef: CircuitRef = { main: false, id: 'inv' };
      const { panels, panelId } = openCircuitTab(initial, subRef, () => 'p2');
      expect(panels).toHaveLength(2);
      expect(panelId).toBe('p2');
      expect(asCircuitPanel(panels[1]).circuitRef).toEqual({
        main: false,
        id: 'inv',
      });
    });

    it('既に同じ回路が開いている場合はそのIDを返す', () => {
      const initial: PanelState[] = [createDefaultPanel(() => 'p1')];
      const { panels, panelId } = openCircuitTab(initial, MAIN_CIRCUIT_REF);
      expect(panels).toHaveLength(1);
      expect(panelId).toBe('p1');
    });

    it('Main と同名のサブ回路は別のタブとして開ける', () => {
      const initial: PanelState[] = [createDefaultPanel(() => 'p1')];
      const subRef: CircuitRef = { main: false, id: 'Main' };
      const { panels, panelId } = openCircuitTab(initial, subRef, () => 'p2');
      expect(panels).toHaveLength(2);
      expect(panelId).toBe('p2');
    });
  });

  describe('closeTab', () => {
    it('タブを閉じられる', () => {
      const panels: PanelState[] = [
        createDefaultPanel(() => 'p1'),
        {
          ...createDefaultPanel(() => 'p2'),
          circuitRef: { main: false, id: 'inv' },
        },
      ];
      expect(closeTab(panels, 'p1')!.map((p) => p.id)).toEqual(['p2']);
    });

    it('最後の1つも閉じられる（タブ0個を許容）', () => {
      const panels: PanelState[] = [createDefaultPanel(() => 'p1')];
      expect(closeTab(panels, 'p1')).toEqual([]);
    });

    it('存在しないIDの場合はnullを返す', () => {
      const panels: PanelState[] = [createDefaultPanel(() => 'p1')];
      expect(closeTab(panels, 'nonexistent')).toBeNull();
    });
  });

  describe('panelsAtom / activePanelAtom', () => {
    it('初期状態は 1 つのパネルがあり、それがアクティブ', () => {
      const store = createStore();
      const panels = store.get(panelsAtom);
      expect(panels).toHaveLength(1);
      expect(store.get(activePanelIdAtom)).toBe(panels[0].id);
    });

    it('activePanelIdAtom が null の場合 undefined を返す', () => {
      const store = createStore();
      store.set(activePanelIdAtom, null);
      expect(store.get(activePanelAtom)).toBeUndefined();
    });

    it('activePanelIdAtom を変更すると別のパネルが返る', () => {
      const store = createStore();
      const { panels, panelId } = openCircuitTab(
        store.get(panelsAtom),
        { main: false, id: 'inv' },
        () => 'new-panel'
      );
      store.set(panelsAtom, panels);
      store.set(activePanelIdAtom, panelId);
      expect(store.get(store.get(activePanelAtom)!).id).toBe('new-panel');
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
      expect(result.map((p) => asCircuitPanel(p).circuitRef)).toEqual([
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
      expect(asCircuitPanel(reopened.panels[1]).circuitRef).toEqual({
        main: false,
        id: 'y',
      });
    });

    it('openCircuitTab は同じ定義のインスタンスタブを編集タブと同一視しない', () => {
      const gen = ids();
      const { panels } = openInstanceTab([], 'ha', ['ha0'], gen);
      const opened = openCircuitTab(panels, { main: false, id: 'ha' }, gen);
      expect(opened.panels).toHaveLength(2);
      expect(asCircuitPanel(opened.panels[1]).instancePath).toBeNull();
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
      expect(result.map((p) => asCircuitPanel(p).instancePath)).toEqual([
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

describe('コンソールのパネル', () => {
  const ref = { name: 'c' };

  it('openConsoleTab: 同じコンソールのタブがあれば再利用し、モードは変えない', () => {
    const initial: PanelState[] = [createDefaultPanel(() => 'p1')];
    const first = openConsoleTab(initial, ref, 'edit', () => 'k1');
    expect(first.panels[1]).toEqual({
      kind: 'console',
      id: 'k1',
      consoleRef: ref,
      mode: 'edit',
    });
    const again = openConsoleTab(first.panels, ref, 'operate', () => 'k2');
    expect(again.panelId).toBe('k1');
    expect(again.panels).toBe(first.panels);
  });

  it('closeConsoleTabs: そのコンソールのタブだけを閉じる', () => {
    const opened = openConsoleTab(
      [createDefaultPanel(() => 'p1')],
      ref,
      'edit',
      () => 'k1'
    ).panels;
    expect(closeConsoleTabs(opened, ref).map((p) => p.id)).toEqual(['p1']);
    expect(closeConsoleTabs(opened, { name: 'other' })).toBe(opened);
  });

  it('回路向けの関数はコンソールのパネルを無視する', () => {
    const panels = openConsoleTab(
      [createDefaultPanel(() => 'p1')],
      ref,
      'edit',
      () => 'k1'
    ).panels;
    expect(isReadOnlyPanel(panels[1])).toBe(false);
    expect(renameCircuitRefInPanels(panels, 'x', 'y')).toBe(panels);
    expect(
      renameInstanceInPanels(panels, { wires: [] }, MAIN_CIRCUIT_REF, 'a', 'b')
    ).toBe(panels);
    // 回路のタブを開くと、コンソールのタブとは別のタブになる
    const opened = openCircuitTab(panels, MAIN_CIRCUIT_REF, () => 'p2');
    expect(opened.panelId).toBe('p1');
  });
});
