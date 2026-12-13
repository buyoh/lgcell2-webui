import { act, renderHook } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { useGridZoom } from '../../../web/hooks/useGridZoom';
import {
  cellSizeAtom,
  viewportOffsetAtom,
} from '../../../web/stores/viewportAtom';

describe('useGridZoom', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    // jsdom はレイアウトを計算しないため、コンテナの矩形を固定する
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

  function renderZoom(
    store: ReturnType<typeof createStore>,
    current: HTMLDivElement | null = container
  ): void {
    const containerRef = { current };
    renderHook(() => useGridZoom(containerRef), {
      wrapper: ({ children }: React.PropsWithChildren) => (
        <Provider store={store}>{children}</Provider>
      ),
    });
  }

  function wheel(deltaY: number, clientX = 0, clientY = 0): void {
    act(() => {
      container.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY,
          clientX,
          clientY,
          bubbles: true,
          cancelable: true,
        })
      );
    });
  }

  it.each([
    // round(60 / 1.1) = 55
    { title: '下スクロールで縮小', initial: 60, deltaY: 100, expected: 55 },
    // round(60 * 1.1) = 66
    { title: '上スクロールで拡大', initial: 60, deltaY: -100, expected: 66 },
    {
      title: 'MIN_CELL_SIZE(16) からは縮小しない',
      initial: 16,
      deltaY: 100,
      expected: 16,
    },
    {
      title: 'MAX_CELL_SIZE(256) からは拡大しない',
      initial: 256,
      deltaY: -100,
      expected: 256,
    },
  ])('ホイール: $title', ({ initial, deltaY, expected }) => {
    const store = createStore();
    store.set(cellSizeAtom, initial);
    renderZoom(store);
    wheel(deltaY);
    expect(store.get(cellSizeAtom)).toBe(expected);
  });

  // カーソル (50, 50) を中心に 60 → 66（倍率 1.1）へ拡大する。
  // newOffset = (offset + 50) * 1.1 - 50
  it.each([
    { offset: { x: 0, y: 0 }, expected: { x: 5, y: 5 } },
    { offset: { x: 120, y: 60 }, expected: { x: 137, y: 71 } },
  ])(
    'カーソル位置を中心にズームし、viewport offset を補正する（初期 offset $offset.x,$offset.y）',
    ({ offset, expected }) => {
      const store = createStore();
      store.set(viewportOffsetAtom, offset);
      renderZoom(store);
      wheel(-100, 50, 50);
      const result = store.get(viewportOffsetAtom);
      expect(result.x).toBeCloseTo(expected.x, 5);
      expect(result.y).toBeCloseTo(expected.y, 5);
    }
  );

  it('containerRef.current が null の場合、wheel イベントを受け付けない', () => {
    const store = createStore();
    renderZoom(store, null);
    wheel(-100);
    expect(store.get(cellSizeAtom)).toBe(60);
  });
});
