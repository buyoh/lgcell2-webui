import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ContextMenu } from '../../../web/components/ContextMenu';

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
    const { getByText } = render(<ContextMenu {...defaultProps} />);
    expect(getByText('Copy')).toBeInTheDocument();
    expect(getByText('Paste')).toBeInTheDocument();
    expect(getByText('Delete')).toBeInTheDocument();
    expect(getByText('Delete with Related Wires')).toBeInTheDocument();
  });

  it('hasSelection=false の場合、Copy/Delete/Delete with Related Wires が disabled', () => {
    const { getByText } = render(
      <ContextMenu {...defaultProps} hasSelection={false} />
    );
    expect(getByText('Copy')).toBeDisabled();
    expect(getByText('Delete')).toBeDisabled();
    expect(getByText('Delete with Related Wires')).toBeDisabled();
  });

  it('hasClipboard=false の場合、Paste が disabled', () => {
    const { getByText } = render(
      <ContextMenu {...defaultProps} hasClipboard={false} />
    );
    expect(getByText('Paste')).toBeDisabled();
  });

  it('Copy クリック時に onCopy と onClose が呼ばれる', () => {
    const { getByText } = render(<ContextMenu {...defaultProps} />);
    fireEvent.click(getByText('Copy'));
    expect(defaultProps.onCopy).toHaveBeenCalledTimes(1);
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('Paste クリック時に onPaste と onClose が呼ばれる', () => {
    const { getByText } = render(<ContextMenu {...defaultProps} />);
    fireEvent.click(getByText('Paste'));
    expect(defaultProps.onPaste).toHaveBeenCalledTimes(1);
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('Delete クリック時に onDelete と onClose が呼ばれる', () => {
    const { getByText } = render(<ContextMenu {...defaultProps} />);
    fireEvent.click(getByText('Delete'));
    expect(defaultProps.onDelete).toHaveBeenCalledTimes(1);
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('Delete with Related Wires クリック時に onDeleteWithRelated と onClose が呼ばれる', () => {
    const { getByText } = render(<ContextMenu {...defaultProps} />);
    fireEvent.click(getByText('Delete with Related Wires'));
    expect(defaultProps.onDeleteWithRelated).toHaveBeenCalledTimes(1);
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape キーで onClose が呼ばれる', () => {
    render(<ContextMenu {...defaultProps} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('メニュー外クリックで onClose が呼ばれる', () => {
    render(<ContextMenu {...defaultProps} />);
    fireEvent.mouseDown(document);
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it('disabled ボタンクリック時にコールバックが呼ばれない', () => {
    const { getByText } = render(
      <ContextMenu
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
});
