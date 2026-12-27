import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ProblemsPanel } from '../../../web/components/ProblemsPanel';
import type { CircuitProblem } from '../../../web/types/circuit';

const problems: CircuitProblem[] = [
  {
    circuit: { main: false, id: 'half_adder' },
    code: 'sub-cell-outside-band',
    message: 'セルが入力ポート列と出力ポート列の間（帯）にありません',
    pos: { x: 3, y: 2 },
  },
  {
    circuit: { main: true },
    code: 'webui-dependency-has-problem',
    message: '定義 half_adder に問題があるため検証できません',
    pos: null,
  },
];

describe('ProblemsPanel', () => {
  it('問題が 0 件なら何も出さない', () => {
    render(
      <ProblemsPanel
        problems={[]}
        expanded={false}
        onExpandedChange={vi.fn()}
        onSelect={vi.fn()}
      />
    );
    expect(screen.queryByRole('region', { name: '問題' })).toBeNull();
    expect(screen.queryByText(/問題はありません/)).toBeNull();
  });

  it('既定は件数の 1 行で、クリックで展開を求める', () => {
    const onExpandedChange = vi.fn();
    render(
      <ProblemsPanel
        problems={problems}
        expanded={false}
        onExpandedChange={onExpandedChange}
        onSelect={vi.fn()}
      />
    );
    const head = screen.getByRole('button', { name: /問題 \(2\)/ });
    expect(head).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('navigation', { name: '問題の一覧' })).toBeNull();
    fireEvent.click(head);
    expect(onExpandedChange).toHaveBeenCalledWith(true);
  });

  it('展開すると「回路名 (x, y) メッセージ」を並べ、行のクリックで onSelect を呼ぶ', () => {
    const onSelect = vi.fn();
    render(
      <ProblemsPanel
        problems={problems}
        expanded
        onExpandedChange={vi.fn()}
        onSelect={onSelect}
      />
    );
    const row = screen.getByRole('button', {
      name: /half_adder\s*\(3, 2\)\s*セルが入力ポート列/,
    });
    fireEvent.click(row);
    expect(onSelect).toHaveBeenCalledWith(problems[0]);
    expect(
      screen.getByRole('button', { name: /Main\s*—\s*定義 half_adder/ })
    ).toBeInTheDocument();
  });
});
