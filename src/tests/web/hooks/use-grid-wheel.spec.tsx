import { act, renderHook } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { useGridWheel } from '../../../web/hooks/useGridWheel';
import { FIGMA_KEYMAP } from '../../../web/utils/keymap-presets';
import type { Keymap } from '../../../web/utils/keymap';
import {
  cellSizeAtom,
  viewportOffsetAtom,
} from '../../../web/stores/viewportAtom';

describe('useGridWheel', () => {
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
    current: HTMLDivElement | null = container,
    keymap?: Keymap
  ): void {
    const containerRef = { current };
    renderHook(() => useGridWheel(containerRef, keymap), {
      wrapper: ({ children }: React.PropsWithChildren) => (
        <Provider store={store}>{children}</Provider>
      ),
    });
  }

  function wheel(
    deltaY: number,
    clientX = 0,
    clientY = 0,
    init: WheelEventInit = {}
  ): void {
    act(() => {
      container.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY,
          clientX,
          clientY,
          bubbles: true,
          cancelable: true,
          ...init,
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

  it('トラックパッド・ピンチの小さな delta は積算し、丸めで消さない', () => {
    const store = createStore();
    renderZoom(store);
    // 1 回の -2px（0.02 段）では round(60 * 1.1^0.02) = 60 のまま
    for (let i = 0; i < 4; i++) wheel(-2);
    expect(store.get(cellSizeAtom)).toBe(60);
    // 積算 0.1 段: round(60 * 1.1^0.1) = round(60.57) = 61
    wheel(-2);
    expect(store.get(cellSizeAtom)).toBe(61);
  });

  it('行単位（deltaMode=1、Firefox のマウスホイール）でも 1 段ズームする', () => {
    const store = createStore();
    renderZoom(store);
    wheel(3, 0, 0, { deltaMode: WheelEvent.DOM_DELTA_LINE });
    expect(store.get(cellSizeAtom)).toBe(55);
  });

  it('上限に達した後に逆向きに回すと、1 回目で縮小する（端数が溜まり続けない）', () => {
    const store = createStore();
    store.set(cellSizeAtom, 250);
    renderZoom(store);
    wheel(-100);
    expect(store.get(cellSizeAtom)).toBe(256);
    for (let i = 0; i < 5; i++) wheel(-100);
    wheel(100);
    // round(256 / 1.1) = 233
    expect(store.get(cellSizeAtom)).toBe(233);
  });

  it('外からセルサイズが変わったら、積算した端数を捨てる', () => {
    const store = createStore();
    renderZoom(store);
    for (let i = 0; i < 4; i++) wheel(-2);
    act(() => store.set(cellSizeAtom, 100));
    wheel(-2);
    // 端数 0.02 段だけ: round(100 * 1.1^0.02) = 100
    expect(store.get(cellSizeAtom)).toBe(100);
  });

  describe('Figma のキーマップ', () => {
    it('ホイールはパンし、Ctrl+ホイール（ピンチ）はズームする', () => {
      const store = createStore();
      renderZoom(store, container, FIGMA_KEYMAP);
      wheel(30, 0, 0, { deltaX: 10 });
      expect(store.get(viewportOffsetAtom)).toEqual({ x: 10, y: 30 });
      expect(store.get(cellSizeAtom)).toBe(60);
      wheel(-100, 0, 0, { ctrlKey: true });
      expect(store.get(cellSizeAtom)).toBe(66);
    });

    it('Shift+ホイールは横方向。deltaX に変換済みなら二重に回さない', () => {
      const store = createStore();
      renderZoom(store, container, FIGMA_KEYMAP);
      wheel(30, 0, 0, { shiftKey: true });
      expect(store.get(viewportOffsetAtom)).toEqual({ x: 30, y: 0 });
      wheel(0, 0, 0, { shiftKey: true, deltaX: 20 });
      expect(store.get(viewportOffsetAtom)).toEqual({ x: 50, y: 0 });
    });
  });
});
