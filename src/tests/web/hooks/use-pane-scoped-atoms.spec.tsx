import { act, renderHook } from '@testing-library/react';
import { atom, createStore, Provider } from 'jotai';
import React from 'react';
import { describe, it, expect } from 'vitest';
import { asCircuitPanel } from '../fixtures/panels';
import type { CircuitJson } from 'lgcell2-core';
import { usePaneScopedAtoms } from '../../../web/hooks/usePaneScopedAtoms';
import type { PanelState } from '../../../web/types/circuit';
import { projectAtom } from '../../../web/stores/projectAtom';
import {
  panelsAtom,
  activePanelIdAtom,
  createDefaultPanel,
} from '../../../web/stores/panelAtom';

function createWrapper(
  store = createStore()
): React.ComponentType<React.PropsWithChildren> {
  return function Wrapper({
    children,
  }: React.PropsWithChildren): React.ReactNode {
    return <Provider store={store}>{children}</Provider>;
  };
}

describe('usePaneScopedAtoms', () => {
  it('viewportOffsetAtom / cellSizeAtom の読み書きが panelAtom に反映される', () => {
    const store = createStore();
    const panelAtom = atom<PanelState>({
      kind: 'circuit',
      id: 'panel-1',
      circuitRef: { main: true },
      viewportOffset: { x: 0, y: 0 },
      cellSize: 60,
    });

    const { result } = renderHook(() => usePaneScopedAtoms(panelAtom), {
      wrapper: createWrapper(store),
    });

    expect(store.get(result.current.viewportOffsetAtom)).toEqual({
      x: 0,
      y: 0,
    });
    expect(store.get(result.current.cellSizeAtom)).toBe(60);

    act(() => {
      store.set(result.current.viewportOffsetAtom, { x: 10, y: 20 });
    });
    expect(asCircuitPanel(store.get(panelAtom)).viewportOffset).toEqual({
      x: 10,
      y: 20,
    });

    act(() => {
      store.set(result.current.viewportOffsetAtom, (prev) => ({
        x: prev.x + 5,
        y: prev.y - 3,
      }));
    });
    expect(asCircuitPanel(store.get(panelAtom)).viewportOffset).toEqual({
      x: 15,
      y: 17,
    });

    act(() => {
      store.set(result.current.cellSizeAtom, 72);
    });
    expect(asCircuitPanel(store.get(panelAtom)).cellSize).toBe(72);

    // NaN は無視し、範囲外の値は範囲内に収める
    act(() => {
      store.set(result.current.cellSizeAtom, NaN);
    });
    expect(asCircuitPanel(store.get(panelAtom)).cellSize).toBe(72);
    act(() => {
      store.set(result.current.cellSizeAtom, 1000);
    });
    expect(asCircuitPanel(store.get(panelAtom)).cellSize).toBe(256);
  });

  it('circuitInputAtom / circuitAtom はアクティブパネルではなく自身の circuitRef の回路を読み書きする', () => {
    const store = createStore();
    store.set(projectAtom, {
      wires: [{ s: [9, 9], d: [9, 8], k: 'p' }],
      defs: { Sub1: { wires: [], in: [[0, 0]], out: [[2, 0]] } },
    });
    // アクティブパネルは Main
    const mainPanel = createDefaultPanel(() => 'main');
    store.set(panelsAtom, [mainPanel]);
    store.set(activePanelIdAtom, 'main');

    const subPanelAtom = atom<PanelState>({
      ...createDefaultPanel(() => 'sub'),
      circuitRef: { main: false, id: 'Sub1' },
    });
    const { result } = renderHook(() => usePaneScopedAtoms(subPanelAtom), {
      wrapper: createWrapper(store),
    });

    expect(store.get(result.current.circuitInputAtom).wires).toEqual([]);
    expect(store.get(result.current.circuitAtom).subPorts).toEqual({
      inputPorts: [{ x: 0, y: 0 }],
      outputPorts: [{ x: 2, y: 0 }],
    });

    const newWires = [
      {
        s: [0, 0] as [number, number],
        d: [1, 0] as [number, number],
        k: 'p' as const,
      },
    ];
    act(() => {
      store.set(result.current.circuitInputAtom, { wires: newWires });
    });
    const project = store.get(projectAtom);
    expect(project.defs?.Sub1?.wires).toEqual(newWires);
    // Main 回路は変更されない
    expect(project.wires).toEqual([{ s: [9, 9], d: [9, 8], k: 'p' }]);
  });

  it('インスタンスタブ（読み取り専用）のパネルでは、circuitInputAtom に書いても project が変わらない', () => {
    const store = createStore();
    const project: CircuitJson = {
      wires: [],
      defs: { inv: { wires: [], in: [[0, 0]], out: [[3, 0]] } },
    };
    store.set(projectAtom, project);
    const panelAtom = atom<PanelState>({
      kind: 'circuit',
      id: 'inst',
      circuitRef: { main: false, id: 'inv' },
      instancePath: ['inv0'],
      viewportOffset: { x: 0, y: 0 },
      cellSize: 60,
    });
    const { result } = renderHook(() => usePaneScopedAtoms(panelAtom), {
      wrapper: createWrapper(store),
    });

    act(() => {
      store.set(result.current.circuitInputAtom, {
        wires: [{ s: [1, 0], d: [2, 0], k: 'p' }],
      });
    });

    expect(store.get(projectAtom)).toBe(project);
  });

  it('インスタンスタブの circuitAtom の markers に、instance がパスと一致するルートの tester だけが入る。編集タブには入らない', () => {
    const store = createStore();
    const project: CircuitJson = {
      wires: [],
      modules: [{ name: 'inv0', def: 'inv', in: [[0, 0]], out: [[3, 0]] }],
      components: [
        { type: 'tester', target: [3, 0], expected: '0', instance: 'inv0' },
        { type: 'tester', target: [0, 0], expected: '1', instance: 'inv1' },
        { type: 'tester', target: [5, 5], expected: '1', loop: true },
      ],
      defs: {
        inv: {
          wires: [],
          in: [[0, 0]],
          out: [[3, 0]],
          components: [{ type: 'clock', target: [1, 1], interval: '1' }],
        },
      },
    };
    store.set(projectAtom, project);
    const panel = (id: string, instancePath: string[] | null) =>
      atom<PanelState>({
        kind: 'circuit',
        id,
        circuitRef: { main: false, id: 'inv' },
        instancePath,
        viewportOffset: { x: 0, y: 0 },
        cellSize: 60,
      });
    const instance = renderHook(
      () => usePaneScopedAtoms(panel('inst', ['inv0'])),
      { wrapper: createWrapper(store) }
    );
    const edit = renderHook(() => usePaneScopedAtoms(panel('def', null)), {
      wrapper: createWrapper(store),
    });

    const clock = {
      kind: 'clock',
      pos: { x: 1, y: 1 },
      interval: '1',
    } as const;
    expect(store.get(instance.result.current.circuitAtom).markers).toEqual([
      clock,
      {
        kind: 'tester',
        pos: { x: 3, y: 0 },
        expected: '0',
        loop: false,
        instance: 'inv0',
      },
    ]);
    expect(store.get(edit.result.current.circuitAtom).markers).toEqual([clock]);
  });

  // パンのたびに parseCircuit が走り、回路の参照が変わると、グリッドの層の memo が効かない（A-1 の回帰）
  it('offset・cellSize を変えても、回路（circuitAtom・circuitInputAtom）の参照は変わらない', () => {
    const store = createStore();
    store.set(projectAtom, { wires: [{ s: [0, 0], d: [1, 0], k: 'p' }] });
    const panelAtom = atom<PanelState>(createDefaultPanel(() => 'p1'));
    const { result } = renderHook(() => usePaneScopedAtoms(panelAtom), {
      wrapper: createWrapper(store),
    });
    const circuit = store.get(result.current.circuitAtom);
    const input = store.get(result.current.circuitInputAtom);

    act(() => {
      store.set(result.current.viewportOffsetAtom, { x: 30, y: 40 });
      store.set(result.current.cellSizeAtom, 40);
    });

    expect(store.get(result.current.circuitAtom)).toBe(circuit);
    expect(store.get(result.current.circuitInputAtom)).toBe(input);
  });
});
