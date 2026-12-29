import React from 'react';
import { render } from '@testing-library/react';
import { Provider } from 'jotai';
import { describe, it, expect, vi } from 'vitest';
import { GridView } from '../../../web/components/GridView';
import {
  MAIN_CIRCUIT_REF,
  type Circuit,
  type CircuitProblem,
} from '../../../web/types/circuit';

class StubResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver =
  StubResizeObserver as unknown as typeof ResizeObserver;

const circuit: Circuit = {
  bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1 },
  cells: [{ x: 0, y: 0 }],
  wires: [{ src: { x: 0, y: 0 }, dst: { x: 1, y: 1 }, kind: 'p' }],
  modules: [],
  parts: [],
  markers: [],
};

function renderGrid(
  cellSize: number,
  selectedCells: Circuit['cells'] = [],
  problems: CircuitProblem[] = []
) {
  return render(
    <GridView
      circuit={circuit}
      cellStates={new Map([['0,0', true]])}
      selectedCells={selectedCells}
      problems={problems}
      handleCellClick={vi.fn()}
      handleBackgroundClick={vi.fn()}
      cellSize={cellSize}
      isDragging={false}
      containerHandlers={{ onMouseDown: vi.fn() }}
      svgHandlers={{
        onMouseDown: vi.fn(),
        onMouseMove: vi.fn(),
        onMouseUp: vi.fn(),
      }}
    />,
    { wrapper: Provider }
  );
}

describe('GridView', () => {
  it.each([
    [16, false],
    [24, false],
    [25, true],
    [256, true],
  ])('cellSize が %ipx のとき、座標ラベルの表示は %s', (cellSize, visible) => {
    const { container } = renderGrid(cellSize);
    const hasCoordinateLabels = Array.from(
      container.querySelectorAll('text')
    ).some((el) => /^\d+,\d+$/.test(el.textContent || ''));
    expect(hasCoordinateLabels).toBe(visible);
  });

  it('セルの rect 要素のサイズが cellSize に従う', () => {
    const { container } = renderGrid(80);
    // 最初の rect がセル。rect が 0 個でも通ってしまわないよう、存在を先に確かめる
    const rects = container.querySelectorAll('rect');
    expect(rects.length).toBeGreaterThan(0);
    expect(rects[0].getAttribute('width')).toBe('80');
    expect(rects[0].getAttribute('height')).toBe('80');
  });

  it('選択中のセルの枠は、ワイヤ・問題の枠より後（前面）に、ポインタのイベントを受けずに描かれる', () => {
    const { container } = renderGrid(
      40,
      [{ x: 0, y: 0 }],
      [
        {
          circuit: MAIN_CIRCUIT_REF,
          code: 'test',
          message: 'm',
          pos: { x: 0, y: 0 },
        },
      ]
    );
    const frame = container.querySelector('[data-selected-pos="0,0"]');
    const wire = container.querySelector('line[marker-end]');
    const problem = container.querySelector('[data-problem-pos="0,0"]');
    for (const below of [wire, problem]) {
      expect(below).not.toBeNull();
      expect(frame).not.toBeNull();
      expect(
        below!.compareDocumentPosition(frame!) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    }
    expect(frame!.closest('[pointer-events="none"]')).not.toBeNull();
  });
});
