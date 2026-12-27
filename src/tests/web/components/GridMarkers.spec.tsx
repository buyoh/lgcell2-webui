import React from 'react';
import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import {
  GridMarkers,
  MARKER_COLOR3_CLASS,
  MARKER_KIND_CLASS,
  TERMINAL_CLASSES,
  type GridMarkersProps,
} from '../../../web/components/GridMarkers';
import { GridCells } from '../../../web/components/GridCells';
import { markerDescriptions } from '../../../web/components/marker-labels';
import type { CellStateMap, ComponentMarker } from '../../../web/types/circuit';

const markers: ComponentMarker[] = [
  { kind: 'cell_color3_light', pos: { x: 6, y: 0 } },
  { kind: 'tester', pos: { x: 1, y: 0 }, expected: '01x0', loop: true },
  { kind: 'generator', pos: { x: 0, y: 0 }, pattern: '0110', loop: false },
  { kind: 'rand_in', pos: { x: 2, y: 0 } },
  { kind: 'clock', pos: { x: 3, y: 0 }, interval: '1/2' },
];

function renderMarkers(props: Partial<GridMarkersProps> = {}) {
  const merged: GridMarkersProps = {
    markers,
    cellStates: new Map(),
    cellSize: 60,
    showLabels: true,
    ...props,
  };
  return render(
    <svg>
      <GridMarkers {...merged} />
    </svg>
  );
}

/**
 * 目印の説明を、GridView と同じく markerDescriptions → GridCells の当たり判定のマスに描く。
 * 0〜7 × 0〜1 のマスを描く
 */
function renderCellTitles(
  list: ComponentMarker[] = markers,
  cellStates: CellStateMap = new Map()
) {
  const allCoords = Array.from({ length: 16 }, (_, i) => ({
    x: i % 8,
    y: Math.floor(i / 8),
  }));
  return render(
    <svg>
      <GridCells
        allCoords={allCoords}
        cellSet={new Set()}
        cellStates={cellStates}
        cellSize={60}
        showLabels={false}
        titles={markerDescriptions(list, cellStates)}
      />
    </svg>
  );
}

function marker(container: HTMLElement, kind: string): Element {
  const el = container.querySelector(`[data-component="${kind}"]`);
  expect(el).not.toBeNull();
  return el!;
}

/** 当たり判定のマス（data-cell）の <title> */
function cellTitle(
  container: HTMLElement,
  x: number,
  y: number
): string | null | undefined {
  const hit = container.querySelector(`[data-cell="${x},${y}"]`);
  expect(hit).not.toBeNull();
  return hit!.querySelector('title')?.textContent;
}

/** 対応表のうち、SCSS に定義されていない（undefined の）キー */
function undefinedKeys(table: Record<string, string | undefined>): string[] {
  return Object.entries(table).flatMap(([key, className]) =>
    typeof className === 'string' ? [] : [key]
  );
}

describe('GridMarkers', () => {
  it('種類 → クラス・color3 の色 → クラス・端子の点のクラスの対応表の全値が SCSS に定義されている', () => {
    expect(undefinedKeys(MARKER_KIND_CLASS)).toEqual([]);
    expect(Object.keys(MARKER_COLOR3_CLASS)).toHaveLength(8);
    expect(undefinedKeys(MARKER_COLOR3_CLASS)).toEqual([]);
    expect(TERMINAL_CLASSES).toHaveLength(3);
    expect(
      undefinedKeys(
        Object.fromEntries(TERMINAL_CLASSES.map((c, i) => [String(i), c]))
      )
    ).toEqual([]);
  });

  it('種類ごとに data-component・data-component-pos を描き、入力 → tester → color3 の順に重ねる', () => {
    const { container } = renderMarkers();
    expect(
      [...container.querySelectorAll('[data-component]')].map((el) => [
        el.getAttribute('data-component'),
        el.getAttribute('data-component-pos'),
      ])
    ).toEqual([
      ['generator', '0,0'],
      ['rand_in', '2,0'],
      ['clock', '3,0'],
      ['tester', '1,0'],
      ['cell_color3_light', '6,0'],
    ]);
  });

  it('ポインタのイベントを受けない（下のセルの当たり判定に通す）。<title> は目印に置かない', () => {
    const { container } = renderMarkers();
    for (const el of container.querySelectorAll('[data-component]')) {
      expect(el.getAttribute('pointer-events')).toBe('none');
    }
    expect(container.querySelector('title')).toBeNull();
  });

  it('説明は当たり判定のマスの <title> に出る（目印の <title> はホバーされなかったバグの再現）', () => {
    const { container } = renderCellTitles();
    expect(cellTitle(container, 0, 0)).toBe('Generator (0, 0): 0110');
    expect(cellTitle(container, 1, 0)).toBe('Tester (1, 0): 01x0 loop');
    expect(cellTitle(container, 2, 0)).toBe('Random (2, 0)');
    expect(cellTitle(container, 3, 0)).toBe('Clock (3, 0): 1/2 s');
    // cell_color3_light は 4 マスのどれでも
    for (const [x, y] of [
      [6, 0],
      [7, 0],
      [6, 1],
      [7, 1],
    ]) {
      expect(cellTitle(container, x, y)).toBe('Color light (6, 0)');
    }
    // 目印のないマスには <title> を描かない
    expect(cellTitle(container, 4, 0)).toBeUndefined();
  });

  it('1 つのマスに複数の目印があれば、説明を改行でつなぐ', () => {
    const { container } = renderCellTitles([
      { kind: 'generator', pos: { x: 0, y: 0 }, pattern: '1', loop: false },
      { kind: 'tester', pos: { x: 0, y: 0 }, expected: '1', loop: false },
    ]);
    expect(cellTitle(container, 0, 0)).toBe(
      'Generator (0, 0): 1\nTester (0, 0): 1'
    );
  });

  it('略号は showLabels のときだけ描き、cell_color3_light は文字を描かない', () => {
    const { container } = renderMarkers();
    expect(
      marker(container, 'generator').querySelector('text')
    ).toHaveTextContent('G');
    expect(marker(container, 'tester').querySelector('text')).toHaveTextContent(
      'V'
    );
    expect(
      marker(container, 'rand_in').querySelector('text')
    ).toHaveTextContent('?');
    expect(marker(container, 'clock').querySelector('text')).toHaveTextContent(
      'C'
    );
    expect(
      marker(container, 'cell_color3_light').querySelector('text')
    ).toBeNull();

    const hidden = renderMarkers({ showLabels: false });
    expect(hidden.container.querySelector('text')).toBeNull();
  });

  it('cell_color3_light の data-color3: 端子の値がなければ none、3 端子の値から color3-N', () => {
    const { container } = renderMarkers();
    expect(
      marker(container, 'cell_color3_light').getAttribute('data-color3')
    ).toBe('none');
    // 1 つでも読めなければ値なし
    const partial = renderMarkers({
      cellStates: new Map([
        ['6,0', true],
        ['7,0', true],
      ]),
    });
    expect(
      marker(partial.container, 'cell_color3_light').getAttribute('data-color3')
    ).toBe('none');

    // R = true、G = false、B = true → 4 + 1 = 5（マゼンタ）
    const states: CellStateMap = new Map([
      ['6,0', true],
      ['7,0', false],
      ['6,1', true],
    ]);
    const lit = renderMarkers({ cellStates: states });
    expect(
      marker(lit.container, 'cell_color3_light').getAttribute('data-color3')
    ).toBe('color3-5');
    // ほかの種類には data-color3 を付けない
    expect(
      marker(lit.container, 'generator').getAttribute('data-color3')
    ).toBeNull();
    // 説明にも今の色が出る
    const titles = renderCellTitles(markers, states);
    expect(cellTitle(titles.container, 7, 1)).toBe(
      'Color light (6, 0): マゼンタ'
    );
  });

  it('インスタンスタブの tester の説明にインスタンスのパスが出る', () => {
    const { container } = renderCellTitles([
      {
        kind: 'tester',
        pos: { x: 3, y: 0 },
        expected: '0',
        loop: false,
        instance: 'adder0/ha1',
      },
    ]);
    expect(cellTitle(container, 3, 0)).toBe('Tester (3, 0): 0 in adder0/ha1');
  });
});
