import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CreateSubCircuitDialog } from '../../../web/components/CreateSubCircuitDialog';

type DialogProps = React.ComponentProps<typeof CreateSubCircuitDialog>;

function renderDialog(props: Partial<DialogProps> = {}) {
  const merged: DialogProps = {
    isOpen: true,
    onClose: vi.fn(),
    onSubmit: vi.fn(),
    validateName: () => null,
    ...props,
  };
  return { ...render(<CreateSubCircuitDialog {...merged} />), ...merged };
}

describe('CreateSubCircuitDialog', () => {
  it('isOpen=false のとき何も表示しない', () => {
    const { container } = renderDialog({ isOpen: false });
    expect(container.innerHTML).toBe('');
  });

  it('名前を入力して追加ボタンで onSubmit が呼ばれる', () => {
    const { onSubmit } = renderDialog();
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'MyCircuit' },
    });
    fireEvent.click(screen.getByText('追加'));
    expect(onSubmit).toHaveBeenCalledWith('MyCircuit', 1, 1);
  });

  it('バリデーションエラー時に追加ボタンが無効化される', () => {
    renderDialog({
      validateName: (name) => (name === '' ? '名前は必須です' : null),
    });
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.change(input, { target: { value: '' } });
    expect(screen.getByText('追加')).toBeDisabled();
  });

  it('バリデーションエラーメッセージが表示される', () => {
    renderDialog({ validateName: () => '重複する名前です' });
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'existing' },
    });
    expect(screen.getByText('重複する名前です')).toBeDefined();
  });

  it('キャンセルボタンで onClose が呼ばれる', () => {
    const { onClose } = renderDialog();
    fireEvent.click(screen.getByText('キャンセル'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape キーで onClose が呼ばれる', () => {
    const { onClose } = renderDialog();
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Enter での送信は <form> のネイティブな暗黙送信に任せている。
  // jsdom は Enter による暗黙送信を再現しないため、submit イベントでの送信と、
  // 暗黙送信が成り立つ構造（追加ボタンが入力欄と同じ form の submit ボタンであること）を分けて確認する
  it('フォーム送信で onSubmit が呼ばれる', () => {
    const { onSubmit } = renderDialog();
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'test' } });
    fireEvent.submit(input.closest('form')!);
    expect(onSubmit).toHaveBeenCalledWith('test', 1, 1);
  });

  it('追加ボタンは識別子の入力欄と同じ form の submit ボタンである', () => {
    renderDialog();
    const input = screen.getByLabelText('識別子:');
    const submit = screen.getByRole('button', { name: '追加' });
    expect(submit).toHaveAttribute('type', 'submit');
    expect(input.closest('form')).not.toBeNull();
    expect(submit.closest('form')).toBe(input.closest('form'));
  });

  it('ポート数の下限は 1 で、0 を入力しても 0 ポートの定義は送信されない', () => {
    const { onSubmit } = renderDialog();
    fireEvent.change(screen.getByLabelText('識別子:'), {
      target: { value: 'test' },
    });
    const inputCount = screen.getByLabelText('入力ポート数:');
    expect(inputCount).toHaveAttribute('min', '1');
    expect(screen.getByLabelText('出力ポート数:')).toHaveAttribute('min', '1');
    fireEvent.change(inputCount, { target: { value: '0' } });
    fireEvent.blur(inputCount);
    expect(inputCount).toHaveValue(1);

    fireEvent.click(screen.getByRole('button', { name: '追加' }));
    expect(onSubmit).toHaveBeenCalledWith('test', 1, 1);
  });
});
