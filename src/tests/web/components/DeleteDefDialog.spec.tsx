import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DeleteDefDialog } from '../../../web/components/DeleteDefDialog';

describe('DeleteDefDialog', () => {
  const target = {
    name: 'half_adder',
    usages: [
      { host: { main: true } as const, count: 1 },
      { host: { main: false, id: 'full_adder' } as const, count: 2 },
    ],
  };

  it('target が null なら表示しない', () => {
    render(
      <DeleteDefDialog target={null} onClose={vi.fn()} onConfirm={vi.fn()} />
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('使用箇所を一覧し、「モジュールごと削除」で onConfirm を呼ぶ', () => {
    const onConfirm = vi.fn();
    render(
      <DeleteDefDialog
        target={target}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );
    expect(
      screen.getByText(/half_adder は次の回路で使われています/)
    ).toBeInTheDocument();
    expect(screen.getByText('Main（1 個）')).toBeInTheDocument();
    expect(screen.getByText('full_adder（2 個）')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'モジュールごと削除' }));
    expect(onConfirm).toHaveBeenCalledWith('half_adder');
  });

  it('キャンセルで onClose を呼ぶ', () => {
    const onClose = vi.fn();
    render(
      <DeleteDefDialog target={target} onClose={onClose} onConfirm={vi.fn()} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'キャンセル' }));
    expect(onClose).toHaveBeenCalled();
  });
});
