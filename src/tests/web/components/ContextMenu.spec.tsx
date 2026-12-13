import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  ContextMenu,
  cellMenuGroups,
  moduleMenuGroups,
} from '../../../web/components/ContextMenu';

type CellMenuProps = Parameters<typeof cellMenuGroups>[0] & {
  x: number;
  y: number;
  onClose: () => void;
};

/** セル用の項目の組で ContextMenu を描く（ContextMenu が項目の組を受け取る形になったため） */
function CellContextMenu({ x, y, onClose, ...rest }: CellMenuProps) {
  return (
    <ContextMenu
      x={x}
      y={y}
      ariaLabel="セル操作"
      groups={cellMenuGroups(rest)}
      onClose={onClose}
    />
  );
}

describe('ContextMenu', () => {
  const defaultProps = {
    x: 100,
    y: 200,
    hasSelection: true,
    hasClipboard: true,
    onCopy: vi.fn(),
    onPaste: vi.fn(),
    onDelete: vi.fn(),
    onDeleteWithRelated: vi.fn(),
    onClose: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('正しいメニュー項目が表示される', () => {
    const { getByText } = render(<CellContextMenu {...defaultProps} />);
    expect(getByText('Copy')).toBeInTheDocument();
    expect(getByText('Paste')).toBeInTheDocument();
    expect(getByText('Delete')).toBeInTheDocument();
    expect(getByText('Delete with Related Wires')).toBeInTheDocument();
  });

  it('hasSelection=false の場合、Copy/Delete/Delete with Related Wires が disabled', () => {
    const { getByText } = render(
      <CellContextMenu {...defaultProps} hasSelection={false} />
    );
    expect(getByText('Copy')).toBeDisabled();
    expect(getByText('Delete')).toBeDisabled();
    expect(getByText('Delete with Related Wires')).toBeDisabled();
  });

  it('hasClipboard=false の場合、Paste が disabled', () => {
    const { getByText } = render(
      <CellContextMenu {...defaultProps} hasClipboard={false} />
    );
    expect(getByText('Paste')).toBeDisabled();
  });

  it('Copy クリック時に onCopy と onClose が呼ばれる', () => {
    const { getByText } = render(<CellContextMenu {...defaultProps} />);
    fireEvent.click(getByText('Copy'));
    expect(defaultProps.onCopy).toHaveBeenCalledTimes(1);
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('Paste クリック時に onPaste と onClose が呼ばれる', () => {
    const { getByText } = render(<CellContextMenu {...defaultProps} />);
    fireEvent.click(getByText('Paste'));
    expect(defaultProps.onPaste).toHaveBeenCalledTimes(1);
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('Delete クリック時に onDelete と onClose が呼ばれる', () => {
    const { getByText } = render(<CellContextMenu {...defaultProps} />);
    fireEvent.click(getByText('Delete'));
    expect(defaultProps.onDelete).toHaveBeenCalledTimes(1);
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('Delete with Related Wires クリック時に onDeleteWithRelated と onClose が呼ばれる', () => {
    const { getByText } = render(<CellContextMenu {...defaultProps} />);
    fireEvent.click(getByText('Delete with Related Wires'));
    expect(defaultProps.onDeleteWithRelated).toHaveBeenCalledTimes(1);
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape キーで onClose が呼ばれる', () => {
    render(<CellContextMenu {...defaultProps} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('メニュー外クリックで onClose が呼ばれる', () => {
    render(<CellContextMenu {...defaultProps} />);
    fireEvent.mouseDown(document);
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('disabled ボタンクリック時にコールバックが呼ばれない', () => {
    const { getByText } = render(
      <CellContextMenu
        {...defaultProps}
        hasSelection={false}
        hasClipboard={false}
      />
    );
    fireEvent.click(getByText('Copy'));
    fireEvent.click(getByText('Paste'));
    fireEvent.click(getByText('Delete'));
    fireEvent.click(getByText('Delete with Related Wires'));
    expect(defaultProps.onCopy).not.toHaveBeenCalled();
    expect(defaultProps.onPaste).not.toHaveBeenCalled();
    expect(defaultProps.onDelete).not.toHaveBeenCalled();
    expect(defaultProps.onDeleteWithRelated).not.toHaveBeenCalled();
  });

  it('モジュール用の項目の組を描き、開けないインスタンスは理由付きで disabled にする', () => {
    const onRemoveWithWires = vi.fn();
    const { getByText } = render(
      <ContextMenu
        x={0}
        y={0}
        ariaLabel="モジュール操作"
        groups={moduleMenuGroups({
          openInstanceDisabledReason: '名前を付けると開けます',
          onOpenDef: vi.fn(),
          onOpenInstance: vi.fn(),
          onRename: vi.fn(),
          onRemove: vi.fn(),
          onRemoveWithWires,
        })}
        onClose={vi.fn()}
      />
    );
    expect(getByText('インスタンスを開く')).toBeDisabled();
    expect(getByText('インスタンスを開く')).toHaveAttribute(
      'title',
      '名前を付けると開けます'
    );
    fireEvent.click(getByText('ワイヤごと削除'));
    expect(onRemoveWithWires).toHaveBeenCalled();
  });
});
