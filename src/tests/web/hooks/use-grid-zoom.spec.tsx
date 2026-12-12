import { act, renderHook } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { useGridZoom } from '../../../web/hooks/useGridZoom';
import {
  cellSizeAtom,
  viewportOffsetAtom,
} from '../../../web/stores/viewportAtom';

function createWrapper(
  store = createStore()
): React.ComponentType<React.PropsWithChildren> {
  return function Wrapper({
    children,
  }: React.PropsWithChildren): React.ReactNode {
    return <Provider store={store}>{children}</Provider>;
  };
}

describe('useGridZoom', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    // JSDOM はレイアウト計算を行わないため getBoundingClientRect をモック
    container.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        right: 200,
        bottom: 200,
        width: 200,
        height: 200,
        x: 0,
        y: 0,
        toJSON: () => {},
      }) as DOMRect;
  });

  afterEach(() => {
    container.remove();
  });

  it('ホイール下スクロール(deltaY > 0)でセルサイズが小さくなる', () => {
    const store = createStore();
    const containerRef = { current: container };

    renderHook(() => useGridZoom(containerRef), {
      wrapper: createWrapper(store),
    });

    act(() => {
      container.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: 100,
          bubbles: true,
          cancelable: true,
        })
      );
    });

    // round(60 / 1.1) = round(54.54) = 55
    expect(store.get(cellSizeAtom)).toBe(55);
  });

  it('ホイール上スクロール(deltaY < 0)でセルサイズが大きくなる', () => {
    const store = createStore();
    const containerRef = { current: container };

    renderHook(() => useGridZoom(containerRef), {
      wrapper: createWrapper(store),
    });

    act(() => {
      container.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: -100,
          bubbles: true,
          cancelable: true,
        })
      );
    });

    // round(60 * 1.1) = 66
    expect(store.get(cellSizeAtom)).toBe(66);
  });

  it('カーソル位置を中心にズームするとき viewport offset が補正される（初期 offset = 0）', () => {
    const store = createStore();
    const containerRef = { current: container };

    renderHook(() => useGridZoom(containerRef), {
      wrapper: createWrapper(store),
    });

    // cursor at (50, 50), containerRect.left = 0, top = 0
    // svgX = 0 + 50 = 50, svgY = 0 + 50 = 50
    // zoom in: scale = 66/60 = 1.1
    // newOffsetX = 50 * 1.1 - 50 = 5, newOffsetY = 50 * 1.1 - 50 = 5
    act(() => {
      container.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: -100,
          clientX: 50,
          clientY: 50,
          bubbles: true,
          cancelable: true,
        })
      );
    });

    const result = store.get(viewportOffsetAtom);
    expect(result.x).toBeCloseTo(5, 5);
    expect(result.y).toBeCloseTo(5, 5);
  });

  it('カーソル位置を中心にズームするとき viewport offset が補正される（非ゼロ offset）', () => {
    const store = createStore();
    store.set(viewportOffsetAtom, { x: 120, y: 60 });
    const containerRef = { current: container };

    renderHook(() => useGridZoom(containerRef), {
      wrapper: createWrapper(store),
    });

    // cursor at (50, 50), containerRect.left = 0, top = 0
    // svgX = 120 + 50 = 170, svgY = 60 + 50 = 110
    // zoom in: scale = 66/60 = 1.1
    // newOffsetX = 170 * 1.1 - 50 = 187 - 50 = 137
    // newOffsetY = 110 * 1.1 - 50 = 121 - 50 = 71
    act(() => {
      container.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: -100,
          clientX: 50,
          clientY: 50,
          bubbles: true,
          cancelable: true,
        })
      );
    });

    const result = store.get(viewportOffsetAtom);
    expect(result.x).toBeCloseTo(137, 5);
    expect(result.y).toBeCloseTo(71, 5);
  });

  it('セルサイズが MIN_CELL_SIZE(16) に達しているとき、ズームアウトしても変化しない', () => {
    const store = createStore();
    store.set(cellSizeAtom, 16);
    const containerRef = { current: container };

    renderHook(() => useGridZoom(containerRef), {
      wrapper: createWrapper(store),
    });

    act(() => {
      container.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: 100,
          bubbles: true,
          cancelable: true,
        })
      );
    });

    // round(16 / 1.1) = round(14.54) = 15 → clamps to 16 → no change
    expect(store.get(cellSizeAtom)).toBe(16);
  });

  it('セルサイズが MAX_CELL_SIZE(256) に達しているとき、ズームインしても変化しない', () => {
    const store = createStore();
    store.set(cellSizeAtom, 256);
    const containerRef = { current: container };

    renderHook(() => useGridZoom(containerRef), {
      wrapper: createWrapper(store),
    });

    act(() => {
      container.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: -100,
          bubbles: true,
          cancelable: true,
        })
      );
    });

    // round(256 * 1.1) = round(281.6) = 282 → clamps to 256 → no change
    expect(store.get(cellSizeAtom)).toBe(256);
  });

  it('containerRef.current が null の場合、wheel イベントを受け付けない', () => {
    const store = createStore();
    const containerRef = { current: null };

    renderHook(() => useGridZoom(containerRef), {
      wrapper: createWrapper(store),
    });

    // null の場合はリスナーが登録されないため、セルサイズは変化しない
    expect(store.get(cellSizeAtom)).toBe(60);
  });
});
