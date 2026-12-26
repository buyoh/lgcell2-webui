import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import {
  CONSOLE_TAB_REASON,
  MODE_CLASS,
  Toolbar,
} from '../../../web/components/Toolbar';
import type { ToolbarProps } from '../../../web/components/Toolbar';

function renderToolbar(props: Partial<ToolbarProps> = {}) {
  const defaultProps: ToolbarProps = {
    mode: 'view',
    onModeChange: vi.fn(),
    cellSize: 60,
    onCellSizeChange: vi.fn(),
    placementCandidates: [],
    placementTarget: null,
    onPlacementTargetChange: vi.fn(),
    isSubCircuit: false,
    partKind: 'toggle_btn',
    onPartKindChange: vi.fn(),
    placementWidth: 1,
    onPlacementWidthChange: vi.fn(),
  };
  const merged = { ...defaultProps, ...props };
  render(<Toolbar {...merged} />);
  return merged;
}

describe('Toolbar', () => {
  it('すべてのモードの配色クラスが SCSS に定義されている（ポートモードボタンの背景色欠落の再現）', () => {
    for (const [mode, className] of Object.entries(MODE_CLASS)) {
      expect(className, mode).toEqual(expect.any(String));
    }
  });

  it('すべてのモードボタンに、そのモードの配色クラスが付く（ポートモードボタンの背景色欠落の再現）', () => {
    renderToolbar({
      isSubCircuit: true,
      placementCandidates: [{ name: 'Sub1', placeable: true, reason: null }],
    });
    const labels: Record<string, string> = {
      view: 'View',
      positive: 'Positive',
      negative: 'Negative',
      delete: 'Delete',
      'place-sub': 'Place',
      'place-part': 'UI Part',
      'place-input-port': 'Input Port',
      'place-output-port': 'Output Port',
    };
    for (const [mode, label] of Object.entries(labels)) {
      expect(screen.getByRole('button', { name: label })).toHaveClass(
        MODE_CLASS[mode as keyof typeof MODE_CLASS]!
      );
    }
  });

  it('サブ回路のとき、ポートモードボタンが aria-pressed を持ち、選択中のモードだけ true になる', () => {
    renderToolbar({ isSubCircuit: true, mode: 'place-input-port' });
    expect(screen.getByRole('button', { name: 'Input Port' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: 'Output Port' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(screen.getByRole('button', { name: 'View' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('Size 入力を空にしても onCellSizeChange が呼ばれない（NaN が渡っていたバグの再現）', () => {
    const { onCellSizeChange } = renderToolbar();
    fireEvent.change(screen.getByLabelText('Size:'), { target: { value: '' } });
    expect(onCellSizeChange).not.toHaveBeenCalled();
  });

  it('「6」→「64」と入力すると onCellSizeChange が 64 で 1 回だけ呼ばれる', () => {
    const { onCellSizeChange } = renderToolbar();
    const input = screen.getByLabelText('Size:');
    fireEvent.change(input, { target: { value: '6' } });
    fireEvent.change(input, { target: { value: '64' } });
    expect(onCellSizeChange).toHaveBeenCalledTimes(1);
    expect(onCellSizeChange).toHaveBeenCalledWith(64);
  });

  it('モードボタンのクリックで onModeChange が呼ばれる', () => {
    const { onModeChange } = renderToolbar();
    fireEvent.click(screen.getByRole('button', { name: 'Positive' }));
    expect(onModeChange).toHaveBeenCalledWith('positive');
  });

  it('place-part のとき UI パーツの種類を選べ、選ぶと onPartKindChange が呼ばれる', () => {
    const { onPartKindChange } = renderToolbar({ mode: 'place-part' });
    const select = screen.getByLabelText('Part:');
    expect(
      Array.from(select.querySelectorAll('option')).map((o) => o.textContent)
    ).toEqual(['Toggle', 'Pulse', 'Push', 'Light']);
    fireEvent.change(select, { target: { value: 'cell_light' } });
    expect(onPartKindChange).toHaveBeenCalledWith('cell_light');
  });

  it('place-part 以外では種類の選択を出さない', () => {
    renderToolbar({ mode: 'view' });
    expect(screen.queryByLabelText('Part:')).toBeNull();
  });

  it('サブ回路のときは UI Part ボタンが無効になる', () => {
    renderToolbar({ isSubCircuit: true });
    expect(screen.getByRole('button', { name: 'UI Part' })).toBeDisabled();
  });

  it('置けない定義は Sub の選択肢で disabled になり、ラベルに理由を添える', () => {
    renderToolbar({
      mode: 'place-sub',
      placementTarget: 'inverter',
      placementCandidates: [
        { name: 'inverter', placeable: true, reason: null },
        { name: 'half_adder', placeable: false, reason: '循環参照' },
      ],
    });
    const options = Array.from(
      screen.getByLabelText('Sub:').querySelectorAll('option')
    );
    expect(options.map((o) => [o.textContent, o.disabled])).toEqual([
      ['inverter', false],
      ['half_adder（循環参照）', true],
    ]);
  });

  it('置ける定義が 1 つもなければ Place ボタンを無効にする', () => {
    renderToolbar({
      placementCandidates: [
        { name: 'empty', placeable: false, reason: 'ポートなし' },
      ],
    });
    expect(screen.getByRole('button', { name: 'Place' })).toBeDisabled();
  });

  it('place-sub のとき配置の幅を変えられる', () => {
    const { onPlacementWidthChange } = renderToolbar({ mode: 'place-sub' });
    fireEvent.change(screen.getByLabelText('幅:'), { target: { value: '3' } });
    expect(onPlacementWidthChange).toHaveBeenCalledWith(3);
  });
});

describe('Toolbar（コンソールタブ）', () => {
  it('disabledReason があれば、モードとセルサイズを無効にして理由を title で示す', () => {
    renderToolbar({ disabledReason: CONSOLE_TAB_REASON, mode: 'positive' });
    for (const name of ['View', 'Positive', 'Delete']) {
      const button = screen.getByRole('button', { name });
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute('title', CONSOLE_TAB_REASON);
    }
    expect(screen.getByLabelText('Size:')).toBeDisabled();
  });
});
