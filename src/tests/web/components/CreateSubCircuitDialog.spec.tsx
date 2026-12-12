import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CreateSubCircuitDialog } from '../../../web/components/CreateSubCircuitDialog';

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

  // Enter での送信は <form> のネイティブな暗黙送信に任せている。
  // jsdom は Enter による暗黙送信を再現しないため、submit イベントでの送信と、
  // 暗黙送信が成り立つ構造（追加ボタンが入力欄と同じ form の submit ボタンであること）を分けて確認する
  it('フォーム送信で onSubmit が呼ばれる', () => {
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
    fireEvent.submit(input.closest('form')!);
    expect(onSubmit).toHaveBeenCalledWith('test', 1, 1);
  });

  it('追加ボタンは識別子の入力欄と同じ form の submit ボタンである', () => {
    render(
      <CreateSubCircuitDialog
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
        validateName={noError}
      />
    );

    const input = screen.getByLabelText('識別子:');
    const submit = screen.getByRole('button', { name: '追加' });
    expect(submit).toHaveAttribute('type', 'submit');
    expect(input.closest('form')).not.toBeNull();
    expect(submit.closest('form')).toBe(input.closest('form'));
  });

  it('ポート数のエラーは、ポート数を直すと解除されて送信できる', () => {
    const onSubmit = vi.fn();
    render(
      <CreateSubCircuitDialog
        isOpen={true}
        onClose={vi.fn()}
        onSubmit={onSubmit}
        validateName={noError}
      />
    );

    fireEvent.change(screen.getByLabelText('識別子:'), {
      target: { value: 'test' },
    });
    fireEvent.change(screen.getByLabelText('入力ポート数:'), {
      target: { value: '0' },
    });
    fireEvent.change(screen.getByLabelText('出力ポート数:'), {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('button', { name: '追加' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('少なくとも1つのポートが必要です')).toBeDefined();

    fireEvent.change(screen.getByLabelText('入力ポート数:'), {
      target: { value: '1' },
    });
    expect(screen.queryByText('少なくとも1つのポートが必要です')).toBeNull();
    const submit = screen.getByRole('button', { name: '追加' });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    expect(onSubmit).toHaveBeenCalledWith('test', 1, 0);
  });
});
