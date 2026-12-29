import React from 'react';
import { render } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { describe, it, expect, vi } from 'vitest';
import { GridView } from '../../../web/components/GridView';
import {
  activePanelIdAtom,
  createDefaultPanel,
  panelsAtom,
} from '../../../web/stores/panelAtom';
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
  problems: CircuitProblem[] = [],
  offset = { x: 0, y: 0 },
  shown: Circuit = circuit,
  cellStates: Map<string, boolean> = new Map([['0,0', true]])
) {
  return render(
    <GridView
      circuit={shown}
      cellStates={cellStates}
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
    { wrapper: withOffset(offset) }
  );
}

/** offset を持つアクティブなパネルの store の Provider（GridView はアクティブなパネルの offset を読む） */
function withOffset(offset: {
  x: number;
  y: number;
}): React.ComponentType<React.PropsWithChildren> {
  const store = createStore();
  store.set(panelsAtom, [
    { ...createDefaultPanel(() => 'p1'), viewportOffset: offset },
  ]);
  store.set(activePanelIdAtom, 'p1');
  return function Wrapper({ children }: React.PropsWithChildren) {
    return <Provider store={store}>{children}</Provider>;
  };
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

  it('viewBox は offset によらず 0 0 w h に固定し、中身の <g> を offset の逆向きに動かす', () => {
    const { container } = renderGrid(40, [], [], { x: 120, y: -80 });
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('viewBox')).toMatch(/^0 0 \S+ \S+$/);
    expect(
      container.querySelector('[data-grid-content]')!.getAttribute('transform')
    ).toBe('translate(-120 80)');
  });

  it('グリッドの地は、表示範囲のマスの数によらず rect 1 枚と path 1 つで描き、空のマスを要素にしない', () => {
    const { container } = renderGrid(16);
    const surface = container.querySelector('[data-grid-surface]')!;
    expect(surface.querySelectorAll('rect')).toHaveLength(1);
    expect(surface.querySelectorAll('path')).toHaveLength(1);
    // 当たり判定も表示範囲を覆う 1 枚で、目印のないマスごとの当たり判定はない
    expect(container.querySelectorAll('[data-grid-hit]')).toHaveLength(1);
    expect(container.querySelector('[data-cell]')).toBeNull();
  });

  it('アクティブなセルは、表示範囲の中のアクティブな実在するセルだけを描く', () => {
    const { container } = renderGrid(
      40,
      [],
      [],
      { x: 0, y: 0 },
      {
        ...circuit,
        cells: [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
          { x: 500, y: 0 },
        ],
      },
      new Map([
        ['0,0', true],
        ['1,1', false],
        ['500,0', true],
      ])
    );
    const active = Array.from(
      container.querySelectorAll('[data-active-cell]')
    ).map((el) => el.getAttribute('data-active-cell'));
    expect(active).toEqual(['0,0']);
  });

  it('アクティブなセルの rect のサイズが cellSize に従う', () => {
    const { container } = renderGrid(80);
    const active = container.querySelector('[data-active-cell="0,0"]');
    expect(active).not.toBeNull();
    expect(active!.getAttribute('width')).toBe('80');
    expect(active!.getAttribute('height')).toBe('80');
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
