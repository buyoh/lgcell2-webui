import { act, renderHook } from '@testing-library/react';
import { atom, createStore, Provider } from 'jotai';
import React from 'react';
import { describe, it, expect } from 'vitest';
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
    expect(store.get(panelAtom).viewportOffset).toEqual({ x: 10, y: 20 });

    act(() => {
      store.set(result.current.viewportOffsetAtom, (prev) => ({
        x: prev.x + 5,
        y: prev.y - 3,
      }));
    });
    expect(store.get(panelAtom).viewportOffset).toEqual({ x: 15, y: 17 });

    act(() => {
      store.set(result.current.cellSizeAtom, 72);
    });
    expect(store.get(panelAtom).cellSize).toBe(72);

    // NaN は無視し、範囲外の値は範囲内に収める
    act(() => {
      store.set(result.current.cellSizeAtom, NaN);
    });
    expect(store.get(panelAtom).cellSize).toBe(72);
    act(() => {
      store.set(result.current.cellSizeAtom, 1000);
    });
    expect(store.get(panelAtom).cellSize).toBe(256);
  });

  it('circuitInputAtom / circuitAtom はアクティブパネルではなく自身の circuitRef の回路を読み書きする', () => {
    const store = createStore();
    store.set(projectAtom, {
      wires: [{ src: [9, 9], dst: [9, 8], kind: 'positive' }],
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
        src: [0, 0] as [number, number],
        dst: [1, 0] as [number, number],
        kind: 'positive' as const,
      },
    ];
    act(() => {
      store.set(result.current.circuitInputAtom, { wires: newWires });
    });
    const project = store.get(projectAtom);
    expect(project.defs?.Sub1?.wires).toEqual(newWires);
    // Main 回路は変更されない
    expect(project.wires).toEqual([
      { src: [9, 9], dst: [9, 8], kind: 'positive' },
    ]);
  });

  it('インスタンスタブ（読み取り専用）のパネルでは、circuitInputAtom に書いても project が変わらない', () => {
    const store = createStore();
    const project: CircuitJson = {
      wires: [],
      defs: { inv: { wires: [], in: [[0, 0]], out: [[3, 0]] } },
    };
    store.set(projectAtom, project);
    const panelAtom = atom<PanelState>({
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
        wires: [{ src: [1, 0], dst: [2, 0], kind: 'positive' }],
      });
    });

    expect(store.get(projectAtom)).toBe(project);
  });
});
