import React from 'react';
import { render } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { describe, it, expect, vi } from 'vitest';
import { GridView } from '../../../web/components/GridView';
import type { Circuit, CellStateMap } from '../../../web/types/circuit';

// ResizeObserver をスタブクラスで差し替える
class StubResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver =
  StubResizeObserver as unknown as typeof ResizeObserver;

function createWrapper(
  store = createStore()
): React.ComponentType<React.PropsWithChildren> {
  return function Wrapper({
    children,
  }: React.PropsWithChildren): React.ReactNode {
    return <Provider store={store}>{children}</Provider>;
  };
}

const mockCircuit: Circuit = {
  bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1 },
  cells: [{ x: 0, y: 0 }],
  wires: [
    {
      src: { x: 0, y: 0 },
      dst: { x: 1, y: 1 },
      kind: 'positive',
    },
  ],
  modules: [],
  parts: [],
};

const mockCellStates: CellStateMap = new Map([['0,0', true]]);

const noopHandler = vi.fn();
const defaultContainerHandlers = { onMouseDown: noopHandler };
const defaultSvgHandlers = {
  onMouseDown: noopHandler,
  onMouseMove: noopHandler,
  onMouseUp: noopHandler,
};

describe('GridView', () => {
  it('cellSize props が正常に受け取られる', () => {
    const store = createStore();
    const mockClick = vi.fn();

    const { container } = render(
      <GridView
        circuit={mockCircuit}
        cellStates={mockCellStates}
        selectedCells={[]}
        handleCellClick={mockClick}
        cellSize={60}
        isDragging={false}
        containerHandlers={defaultContainerHandlers}
        svgHandlers={defaultSvgHandlers}
      />,
      { wrapper: createWrapper(store) }
    );

    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('cellSize が 24px 以下の場合、座標ラベルが表示されない', () => {
    const store = createStore();
    const mockClick = vi.fn();

    const { container } = render(
      <GridView
        circuit={mockCircuit}
        cellStates={mockCellStates}
        selectedCells={[]}
        handleCellClick={mockClick}
        cellSize={24}
        isDragging={false}
        containerHandlers={defaultContainerHandlers}
        svgHandlers={defaultSvgHandlers}
      />,
      { wrapper: createWrapper(store) }
    );

    // 座標ラベルを検索（例："0,0" というテキスト）
    const textElements = container.querySelectorAll('text');
    const hasCoordinateLabels = Array.from(textElements).some((el) =>
      /^\d+,\d+$/.test(el.textContent || '')
    );

    expect(hasCoordinateLabels).toBe(false);
  });

  it('cellSize が 25px 以上の場合、座標ラベルが表示される', () => {
    const store = createStore();
    const mockClick = vi.fn();

    const { container } = render(
      <GridView
        circuit={mockCircuit}
        cellStates={mockCellStates}
        selectedCells={[]}
        handleCellClick={mockClick}
        cellSize={25}
        isDragging={false}
        containerHandlers={defaultContainerHandlers}
        svgHandlers={defaultSvgHandlers}
      />,
      { wrapper: createWrapper(store) }
    );

    // 座標ラベルを検索
    const textElements = container.querySelectorAll('text');
    const hasCoordinateLabels = Array.from(textElements).some((el) =>
      /^\d+,\d+$/.test(el.textContent || '')
    );

    expect(hasCoordinateLabels).toBe(true);
  });

  it('cellSize が小さい場合（16px）でも座標ラベルが非表示', () => {
    const store = createStore();
    const mockClick = vi.fn();

    const { container } = render(
      <GridView
        circuit={mockCircuit}
        cellStates={mockCellStates}
        selectedCells={[]}
        handleCellClick={mockClick}
        cellSize={16}
        isDragging={false}
        containerHandlers={defaultContainerHandlers}
        svgHandlers={defaultSvgHandlers}
      />,
      { wrapper: createWrapper(store) }
    );

    const textElements = container.querySelectorAll('text');
    const hasCoordinateLabels = Array.from(textElements).some((el) =>
      /^\d+,\d+$/.test(el.textContent || '')
    );

    expect(hasCoordinateLabels).toBe(false);
  });

  it('cellSize が大きい場合（256px）でも座標ラベルが表示される', () => {
    const store = createStore();
    const mockClick = vi.fn();

    const { container } = render(
      <GridView
        circuit={mockCircuit}
        cellStates={mockCellStates}
        selectedCells={[]}
        handleCellClick={mockClick}
        cellSize={256}
        isDragging={false}
        containerHandlers={defaultContainerHandlers}
        svgHandlers={defaultSvgHandlers}
      />,
      { wrapper: createWrapper(store) }
    );

    const textElements = container.querySelectorAll('text');
    const hasCoordinateLabels = Array.from(textElements).some((el) =>
      /^\d+,\d+$/.test(el.textContent || '')
    );

    expect(hasCoordinateLabels).toBe(true);
  });

  it('セルの rect 要素のサイズが cellSize に従う', () => {
    const store = createStore();
    const mockClick = vi.fn();
    const testCellSize = 80;

    const { container } = render(
      <GridView
        circuit={mockCircuit}
        cellStates={mockCellStates}
        selectedCells={[]}
        handleCellClick={mockClick}
        cellSize={testCellSize}
        isDragging={false}
        containerHandlers={defaultContainerHandlers}
        svgHandlers={defaultSvgHandlers}
      />,
      { wrapper: createWrapper(store) }
    );

    const rectElements = container.querySelectorAll('rect');
    // セルグリッドの rect を確認（最初の rect がセル）
    // rect が 0 個でも通ってしまわないよう、存在を先に確かめる
    expect(rectElements.length).toBeGreaterThan(0);
    const cellRect = rectElements[0];
    expect(cellRect.getAttribute('width')).toBe(testCellSize.toString());
    expect(cellRect.getAttribute('height')).toBe(testCellSize.toString());
  });
});
