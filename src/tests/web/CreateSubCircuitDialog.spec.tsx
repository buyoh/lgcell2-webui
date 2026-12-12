import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CreateSubCircuitDialog } from '../../web/components/CreateSubCircuitDialog';

describe('CreateSubCircuitDialog', () => {
  const noError = () => null;

  it('isOpen=false のとき何も表示しない', () => {
    const { container } = render(
      <CreateSubCircuitDialog
        isOpen={false}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        validateName={noError}
      />
    );

    expect(container.innerHTML).toBe('');
  });

  it('isOpen=true のときダイアログが表示される', () => {
    render(
      <CreateSubCircuitDialog
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        validateName={noError}
      />
    );

    expect(screen.getByText('サブ回路の追加')).toBeDefined();
    expect(screen.getByText('追加')).toBeDefined();
    expect(screen.getByText('キャンセル')).toBeDefined();
  });

  it('名前を入力して追加ボタンで onSubmit が呼ばれる', () => {
    const onSubmit = vi.fn();
    render(
      <CreateSubCircuitDialog
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={onSubmit}
        validateName={noError}
      />
    );

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'MyCircuit' } });
    fireEvent.click(screen.getByText('追加'));
    expect(onSubmit).toHaveBeenCalledWith('MyCircuit', 1, 1);
  });

  it('バリデーションエラー時に追加ボタンが無効化される', () => {
    const validateName = (name: string) =>
      name === '' ? '名前は必須です' : null;
    render(
      <CreateSubCircuitDialog
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        validateName={validateName}
      />
    );

    const input = screen.getByRole('textbox');
    // 一度有効な値を入力してからクリアする
    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.change(input, { target: { value: '' } });

    const submitBtn = screen.getByText('追加');
    expect(submitBtn).toBeDisabled();
  });

  it('バリデーションエラーメッセージが表示される', () => {
    const validateName = () => '重複する名前です';
    render(
      <CreateSubCircuitDialog
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        validateName={validateName}
      />
    );

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'existing' } });
    expect(screen.getByText('重複する名前です')).toBeDefined();
  });

  it('キャンセルボタンで onClose が呼ばれる', () => {
    const onClose = vi.fn();
    render(
      <CreateSubCircuitDialog
        isOpen={true}
        onClose={onClose}
        onSubmit={vi.fn()}
        validateName={noError}
      />
    );

    fireEvent.click(screen.getByText('キャンセル'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape キーで onClose が呼ばれる', () => {
    const onClose = vi.fn();
    render(
      <CreateSubCircuitDialog
        isOpen={true}
        onClose={onClose}
        onSubmit={vi.fn()}
        validateName={noError}
      />
    );

    const input = screen.getByRole('textbox');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Enter キーで onSubmit が呼ばれる', () => {
    const onSubmit = vi.fn();
    render(
      <CreateSubCircuitDialog
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={onSubmit}
        validateName={noError}
      />
    );

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'test' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledWith('test', 1, 1);
  });
});
