import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import {
  GridParts,
  PART_KIND_CLASS,
  type GridPartsProps,
} from '../../../web/components/GridParts';
import type { ButtonStateMap, UiPart } from '../../../web/types/circuit';

const parts: UiPart[] = [
  { kind: 'toggle_btn', pos: { x: 0, y: 0 } },
  { kind: 'pulse_btn', pos: { x: 1, y: 0 } },
  { kind: 'push_btn', pos: { x: 2, y: 0 } },
  { kind: 'cell_light', pos: { x: 3, y: 0 } },
];

function renderParts(props: Partial<GridPartsProps> = {}) {
  const merged: GridPartsProps = {
    parts,
    cellStates: new Map(),
    cellSize: 60,
    showLabels: true,
    ...props,
  };
  return render(
    <svg>
      <GridParts {...merged} />
    </svg>
  );
}

function part(container: HTMLElement, x: number, y: number): Element {
  const el = container.querySelector(`[data-part-pos="${x},${y}"]`);
  expect(el).not.toBeNull();
  return el!;
}

const allButtons: ButtonStateMap = new Map([
  ['0,0', { kind: 'toggle_btn', value: false }],
  ['1,0', { kind: 'pulse_btn', value: false }],
  ['2,0', { kind: 'push_btn', value: true }],
]);

describe('GridParts', () => {
  it('PART_KIND_CLASS の全種類が SCSS に定義されている', () => {
    for (const [kind, className] of Object.entries(PART_KIND_CLASS)) {
      expect(className, kind).toEqual(expect.any(String));
    }
  });

  it('4 種類を data-part で描く', () => {
    const { container } = renderParts();
    expect(
      Array.from(container.querySelectorAll('[data-part]')).map((el) =>
        el.getAttribute('data-part')
      )
    ).toEqual(['toggle_btn', 'pulse_btn', 'push_btn', 'cell_light']);
  });

  it('ライトは対象セルの値に応じて data-lit になる', () => {
    const { container, rerender } = renderParts();
    expect(part(container, 3, 0)).toHaveAttribute('data-lit', 'false');
    rerender(
      <svg>
        <GridParts
          parts={parts}
          cellStates={new Map([['3,0', true]])}
          cellSize={60}
          showLabels
        />
      </svg>
    );
    expect(part(container, 3, 0)).toHaveAttribute('data-lit', 'true');
  });

  it('onButtonPress がなければ、ボタンは role="button" を持たず操作できない', () => {
    renderParts({ buttonStates: allButtons });
    expect(screen.queryAllByRole('button')).toEqual([]);
  });

  it('値が true のボタンに data-pressed が付く（モードを問わない）', () => {
    const { container } = renderParts({ buttonStates: allButtons });
    expect(part(container, 2, 0)).toHaveAttribute('data-pressed', 'true');
    expect(part(container, 0, 0)).not.toHaveAttribute('data-pressed');
  });

  describe('操作できるボタン', () => {
    it('pointerdown / pointerup で onButtonPress / onButtonRelease が呼ばれる', () => {
      const onButtonPress = vi.fn();
      const onButtonRelease = vi.fn();
      renderParts({ buttonStates: allButtons, onButtonPress, onButtonRelease });

      const toggle = screen.getByRole('button', {
        name: 'Toggle button (0, 0)',
      });
      fireEvent.pointerDown(toggle, { button: 0 });
      expect(onButtonPress).toHaveBeenCalledWith({ x: 0, y: 0 });
      fireEvent.pointerUp(toggle, { button: 0 });
      expect(onButtonRelease).toHaveBeenCalledWith({ x: 0, y: 0 });
    });

    it('主ボタン以外の pointerdown では押さない', () => {
      const onButtonPress = vi.fn();
      renderParts({ buttonStates: allButtons, onButtonPress });
      fireEvent.pointerDown(
        screen.getByRole('button', { name: 'Push button (2, 0)' }),
        { button: 2 }
      );
      expect(onButtonPress).not.toHaveBeenCalled();
    });

    it('Enter・Space の keydown で押し、keyup で離す（repeat は無視）', () => {
      const onButtonPress = vi.fn();
      const onButtonRelease = vi.fn();
      renderParts({ buttonStates: allButtons, onButtonPress, onButtonRelease });
      const push = screen.getByRole('button', { name: 'Push button (2, 0)' });

      fireEvent.keyDown(push, { key: ' ' });
      fireEvent.keyDown(push, { key: ' ', repeat: true });
      fireEvent.keyUp(push, { key: ' ' });

      expect(onButtonPress).toHaveBeenCalledTimes(1);
      expect(onButtonRelease).toHaveBeenCalledTimes(1);
    });

    it('toggle と push は aria-pressed を持ち、pulse は持たない', () => {
      renderParts({ buttonStates: allButtons, onButtonPress: vi.fn() });
      expect(
        screen.getByRole('button', { name: 'Push button (2, 0)' })
      ).toHaveAttribute('aria-pressed', 'true');
      expect(
        screen.getByRole('button', { name: 'Toggle button (0, 0)' })
      ).toHaveAttribute('aria-pressed', 'false');
      expect(
        screen.getByRole('button', { name: 'Pulse button (1, 0)' })
      ).not.toHaveAttribute('aria-pressed');
    });

    it('buttonStates にないボタンと、種類が回路と違うボタンは操作できない', () => {
      renderParts({
        buttonStates: new Map([
          // (0,0) は回路では toggle だが、シミュレータは push として持っている（置き換え後）
          ['0,0', { kind: 'push_btn', value: false }],
          ['1,0', { kind: 'pulse_btn', value: false }],
        ]),
        onButtonPress: vi.fn(),
      });
      expect(
        screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))
      ).toEqual(['Pulse button (1, 0)']);
    });
  });
});
