import React from 'react';
import { render } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { GridWires, WIRE_CLASS } from '../../../web/components/GridWires';
import type { Wire } from '../../../web/types/circuit';

const wires: Wire[] = [
  { src: { x: 0, y: 0 }, dst: { x: 1, y: 0 }, kind: 'p' },
  { src: { x: 0, y: 1 }, dst: { x: 1, y: 1 }, kind: 'n' },
];

function renderTwoGrids() {
  return render(
    <>
      <svg data-testid="grid-a">
        <GridWires wires={wires} cellSize={60} />
      </svg>
      <svg data-testid="grid-b">
        <GridWires wires={wires} cellSize={60} />
      </svg>
    </>
  );
}

describe('GridWires', () => {
  it('2 つ描画しても marker の id が document 内で重複しない（固定 ID だったバグの再現）', () => {
    const { container } = renderTwoGrids();
    const ids = Array.from(container.querySelectorAll('marker')).map(
      (m) => m.id
    );
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
  });

  it('各ワイヤの marker-end は同じ svg 内の、極性に合った marker を参照する', () => {
    const { getByTestId } = renderTwoGrids();
    for (const testId of ['grid-a', 'grid-b']) {
      const svg = getByTestId(testId);
      const lines = Array.from(svg.querySelectorAll('line'));
      expect(lines).toHaveLength(2);
      lines.forEach((line, i) => {
        const ref = line.getAttribute('marker-end');
        const id = ref?.match(/^url\(#(.+)\)$/)?.[1];
        expect(id).toBeDefined();
        const marker = svg.querySelector(`marker[id="${id}"]`);
        expect(marker).not.toBeNull();
        // 極性の値は 1 文字（p / n）なので、部分一致ではなく末尾の名前で確かめる
        expect(id).toMatch(
          wires[i].kind === 'p' ? /-arrow-positive$/ : /-arrow-negative$/
        );
      });
    }
  });

  it('WIRE_CLASS のすべての値が SCSS に定義されている', () => {
    for (const [kind, classes] of Object.entries(WIRE_CLASS)) {
      expect(classes.line, `${kind}.line`).toEqual(expect.any(String));
      expect(classes.arrow, `${kind}.arrow`).toEqual(expect.any(String));
    }
  });

  it('ワイヤの線はポインタのイベントを受けない（下のセル・UI パーツの当たり判定に通す）', () => {
    const { getByTestId } = renderTwoGrids();
    for (const line of Array.from(
      getByTestId('grid-a').querySelectorAll('line')
    )) {
      expect(line).toHaveAttribute('pointer-events', 'none');
    }
  });
});
