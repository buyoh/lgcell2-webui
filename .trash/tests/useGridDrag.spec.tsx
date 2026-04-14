import { act, renderHook } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import React from 'react';
import type React from 'react';
import { useGridDrag } from '../../web/hooks/useGridDrag';
import { viewportOffsetAtom } from '../../web/stores/viewportAtom';

function createWrapper(store = createStore()): React.ComponentType<React.PropsWithChildren> {
  return function Wrapper({ children }: React.PropsWithChildren): React.ReactNode {
    return <Provider store={store}>{children}</Provider>;
  };
}

describe('useGridDrag', () => {
  it('初期状態では viewport offset は 0,0 で dragging ではない', () => {
    const store = createStore();
    const { result } = renderHook(() => useGridDrag(), {
      wrapper: createWrapper(store),
    });

    expect(store.get(viewportOffsetAtom)).toEqual({ x: 0, y: 0 });
    expect(result.current.isDragging).toBe(false);
  });

  it('shift+左クリック(button=0, shiftKey=true) の mousedown と mousemove で viewport offset が更新される', () => {
    const store = createStore();
    const { result } = renderHook(() => useGridDrag(), {
      wrapper: createWrapper(store),
    });
    const preventDefault = jest.fn();

    act(() => {
      result.current.handlers.onMouseDown({
        button: 0,
        shiftKey: true,
        clientX: 100,
        clientY: 120,
        preventDefault,
      } as unknown as React.MouseEvent<HTMLElement>);
    });

    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 80, clientY: 90 }));
    });

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(store.get(viewportOffsetAtom)).toEqual({ x: 20, y: 30 });
    expect(result.current.isDragging).toBe(true);
  });

  it('左クリック(button=0, shiftKey=false) の mousedown ではドラッグが開始されない', () => {
    const store = createStore();
    const { result } = renderHook(() => useGridDrag(), {
      wrapper: createWrapper(store),
    });
    const preventDefault = jest.fn();

    act(() => {
      result.current.handlers.onMouseDown({
        button: 0,
        clientX: 100,
        clientY: 120,
        preventDefault,
      } as unknown as React.MouseEvent<HTMLElement>);
    });

    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 80, clientY: 90 }));
    });

    expect(preventDefault).not.toHaveBeenCalled();
    expect(store.get(viewportOffsetAtom)).toEqual({ x: 0, y: 0 });
    expect(result.current.isDragging).toBe(false);
  });

  it('mouseup 後は dragging が終了し、その後の mousemove で viewport offset は変わらない', () => {
    const store = createStore();
    const { result } = renderHook(() => useGridDrag(), {
      wrapper: createWrapper(store),
    });

    act(() => {
      result.current.handlers.onMouseDown({
        button: 0,
        shiftKey: true,
        clientX: 40,
        clientY: 50,
        preventDefault: jest.fn(),
      } as unknown as React.MouseEvent<HTMLElement>);
    });

    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 10, clientY: 20 }));
    });

    expect(store.get(viewportOffsetAtom)).toEqual({ x: 30, y: 30 });

    act(() => {
      window.dispatchEvent(new MouseEvent('mouseup'));
    });

    expect(result.current.isDragging).toBe(false);

    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 0, clientY: 0 }));
    });

    expect(store.get(viewportOffsetAtom)).toEqual({ x: 30, y: 30 });
  });

  it('右クリック(button=2) の mousedown ではドラッグが開始されない', () => {
    const store = createStore();
    const { result } = renderHook(() => useGridDrag(), {
      wrapper: createWrapper(store),
    });
    const preventDefault = jest.fn();

    act(() => {
      result.current.handlers.onMouseDown({
        button: 2,
        shiftKey: false,
        clientX: 100,
        clientY: 120,
        preventDefault,
      } as unknown as React.MouseEvent<HTMLElement>);
    });

    act(() => {
      window.dispatchEvent(new MouseEvent('mousemove', { clientX: 80, clientY: 90 }));
    });

    expect(preventDefault).not.toHaveBeenCalled();
    expect(store.get(viewportOffsetAtom)).toEqual({ x: 0, y: 0 });
    expect(result.current.isDragging).toBe(false);
  });
});