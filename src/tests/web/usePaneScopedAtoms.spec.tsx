import { act, renderHook } from '@testing-library/react';
import { atom, createStore, Provider } from 'jotai';
import React from 'react';
import { usePaneScopedAtoms } from '../../web/hooks/usePaneScopedAtoms';
import type { PanelState } from '../../web/types/circuit';
import { CELL_GAP } from '../../web/utils/gridGeometry';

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
  });

  it('syncBoundsAtom は前回 bounds 差分に応じて viewportOffset を補正する', () => {
    const store = createStore();
    const panelAtom = atom<PanelState>({
      id: 'panel-2',
      circuitRef: { main: true },
      viewportOffset: { x: 0, y: 0 },
      cellSize: 60,
    });

    const { result } = renderHook(() => usePaneScopedAtoms(panelAtom), {
      wrapper: createWrapper(store),
    });

    act(() => {
      store.set(result.current.syncBoundsAtom, { minX: 0, minY: 0 });
    });
    expect(store.get(panelAtom).viewportOffset).toEqual({ x: 0, y: 0 });

    act(() => {
      store.set(result.current.syncBoundsAtom, { minX: -1, minY: 2 });
    });

    const pitch = 60 + CELL_GAP;
    expect(store.get(panelAtom).viewportOffset).toEqual({
      x: (0 - -1) * pitch,
      y: (0 - 2) * pitch,
    });
  });

  it('syncBoundsAtom は現在の cellSize を使って補正量を計算する', () => {
    const store = createStore();
    const panelAtom = atom<PanelState>({
      id: 'panel-3',
      circuitRef: { main: true },
      viewportOffset: { x: 0, y: 0 },
      cellSize: 60,
    });

    const { result } = renderHook(() => usePaneScopedAtoms(panelAtom), {
      wrapper: createWrapper(store),
    });

    act(() => {
      store.set(result.current.syncBoundsAtom, { minX: 0, minY: 0 });
      store.set(result.current.cellSizeAtom, 80);
      store.set(result.current.syncBoundsAtom, { minX: 1, minY: 0 });
    });

    expect(store.get(panelAtom).viewportOffset).toEqual({
      x: (0 - 1) * (80 + CELL_GAP),
      y: 0,
    });
  });
});
