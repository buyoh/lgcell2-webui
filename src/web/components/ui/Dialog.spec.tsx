import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Dialog } from './Dialog';

function renderDialog(onClose = vi.fn()) {
  const view = render(
    <Dialog
      isOpen={true}
      title="テスト"
      onClose={onClose}
      footer={<button type="button">OK</button>}
    >
      <input aria-label="最初" />
      <input aria-label="二番目" />
    </Dialog>
  );
  return { ...view, onClose };
}

describe('Dialog', () => {
  it('開くと title 名の dialog が取得でき、最初の入力欄にフォーカスがある', () => {
    renderDialog();
    expect(screen.getByRole('dialog', { name: 'テスト' })).toBeInTheDocument();
    expect(screen.getByLabelText('最初')).toHaveFocus();
  });

  it('Tab / Shift+Tab で最初と最後の要素の間を折り返す', () => {
    renderDialog();
    const dialog = screen.getByRole('dialog');
    const first = screen.getByLabelText('最初');
    const last = screen.getByRole('button', { name: 'OK' });

    last.focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(first).toHaveFocus();

    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });

  it('dialog 自身にフォーカスがあるときの Shift+Tab は末尾の要素へ移る', () => {
    renderDialog();
    const dialog = screen.getByRole('dialog');
    dialog.focus();
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(screen.getByRole('button', { name: 'OK' })).toHaveFocus();
  });

  it('内部のボタンにフォーカスがあるときも Escape で onClose が呼ばれる', () => {
    const { onClose } = renderDialog();
    const button = screen.getByRole('button', { name: 'OK' });
    button.focus();
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('背景の mousedown で onClose が呼ばれ、ダイアログ内の mousedown では呼ばれない', () => {
    const { onClose } = renderDialog();
    const dialog = screen.getByRole('dialog');
    fireEvent.mouseDown(dialog);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(dialog.parentElement!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('閉じると、開く前にフォーカスしていた要素へフォーカスが戻る', () => {
    function Harness(): React.ReactNode {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            開く
          </button>
          <Dialog isOpen={open} title="テスト" onClose={() => setOpen(false)}>
            <input aria-label="中" />
          </Dialog>
        </>
      );
    }
    render(<Harness />);
    const opener = screen.getByRole('button', { name: '開く' });
    opener.focus();
    fireEvent.click(opener);
    expect(screen.getByLabelText('中')).toHaveFocus();
    fireEvent.keyDown(screen.getByLabelText('中'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
  });

  it('開いたまま onClose を別の関数に差し替えて再描画しても、フォーカスが移動しない', () => {
    const { rerender } = renderDialog();
    const second = screen.getByLabelText('二番目');
    second.focus();
    const onClose = vi.fn();
    rerender(
      <Dialog
        isOpen={true}
        title="テスト"
        onClose={onClose}
        footer={<button type="button">OK</button>}
      >
        <input aria-label="最初" />
        <input aria-label="二番目" />
      </Dialog>
    );
    expect(second).toHaveFocus();
    fireEvent.keyDown(second, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
