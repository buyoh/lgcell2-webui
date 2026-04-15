import { act, renderHook } from '@testing-library/react';
import { atom, createStore, Provider } from 'jotai';
import React from 'react';
import { usePaneScopedAtoms } from '../../web/hooks/usePaneScopedAtoms';
import type { PanelState } from '../../web/types/circuit';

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
});
