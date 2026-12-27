import React from 'react';
import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import {
  GridMarkers,
  MARKER_COLOR3_CLASS,
  MARKER_KIND_CLASS,
  type GridMarkersProps,
} from '../../../web/components/GridMarkers';
import type { ComponentMarker } from '../../../web/types/circuit';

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

function marker(container: HTMLElement, kind: string): Element {
  const el = container.querySelector(`[data-component="${kind}"]`);
  expect(el).not.toBeNull();
  return el!;
}

function titleOf(el: Element): string | null | undefined {
  return el.querySelector('title')?.textContent;
}

/** 対応表のうち、SCSS に定義されていない（undefined の）キー */
function undefinedKeys(table: Record<string, string | undefined>): string[] {
  return Object.entries(table).flatMap(([key, className]) =>
    typeof className === 'string' ? [] : [key]
  );
}

describe('GridMarkers', () => {
  it('種類 → クラスと color3 の色 → クラスの対応表の全値が SCSS に定義されている', () => {
    expect(undefinedKeys(MARKER_KIND_CLASS)).toEqual([]);
    expect(Object.keys(MARKER_COLOR3_CLASS)).toHaveLength(8);
    expect(undefinedKeys(MARKER_COLOR3_CLASS)).toEqual([]);
  });

  it('種類ごとに data-component・data-component-pos と <title> を描き、入力 → tester → color3 の順に重ねる', () => {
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
    expect(titleOf(marker(container, 'generator'))).toBe(
      'Generator (0, 0): 0110'
    );
    expect(titleOf(marker(container, 'tester'))).toBe(
      'Tester (1, 0): 01x0 loop'
    );
    expect(titleOf(marker(container, 'rand_in'))).toBe('Random (2, 0)');
    expect(titleOf(marker(container, 'clock'))).toBe('Clock (3, 0): 1/2 s');
    expect(titleOf(marker(container, 'cell_color3_light'))).toBe(
      'Color light (6, 0)'
    );
  });

  it('ポインタのイベントを受けない（下のセルの当たり判定に通す）', () => {
    const { container } = renderMarkers();
    for (const el of container.querySelectorAll('[data-component]')) {
      expect(el.getAttribute('pointer-events')).toBe('none');
    }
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
    const lit = renderMarkers({
      cellStates: new Map([
        ['6,0', true],
        ['7,0', false],
        ['6,1', true],
      ]),
    });
    const el = marker(lit.container, 'cell_color3_light');
    expect(el.getAttribute('data-color3')).toBe('color3-5');
    expect(titleOf(el)).toBe('Color light (6, 0): マゼンタ');
    // ほかの種類には data-color3 を付けない
    expect(
      marker(lit.container, 'generator').getAttribute('data-color3')
    ).toBeNull();
  });

  it('インスタンスタブの tester の <title> にインスタンスのパスが出る', () => {
    const { container } = renderMarkers({
      markers: [
        {
          kind: 'tester',
          pos: { x: 3, y: 0 },
          expected: '0',
          loop: false,
          instance: 'adder0/ha1',
        },
      ],
    });
    expect(titleOf(marker(container, 'tester'))).toBe(
      'Tester (3, 0): 0 in adder0/ha1'
    );
  });
});
