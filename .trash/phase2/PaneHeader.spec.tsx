import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { PaneHeader } from '../../web/components/PaneHeader';

describe('PaneHeader', () => {
  const defaultProps = {
    panelTitle: 'Test Panel',
    isActive: false,
    isSinglePane: false,
    onSplitHorizontal: jest.fn(),
    onSplitVertical: jest.fn(),
    onClosePane: jest.fn(),
    onActivate: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('パネルタイトルを表示する', () => {
    render(<PaneHeader {...defaultProps} />);
    expect(screen.getByText('Test Panel')).toBeInTheDocument();
  });

  it('アクティブ時に active クラスが付く', () => {
    const { container } = render(<PaneHeader {...defaultProps} isActive={true} />);
    expect(container.querySelector('.pane-header--active')).toBeInTheDocument();
  });

  it('非アクティブ時に active クラスが付かない', () => {
    const { container } = render(<PaneHeader {...defaultProps} isActive={false} />);
    expect(container.querySelector('.pane-header--active')).not.toBeInTheDocument();
  });

  it('分割ボタンをクリックするとコールバックが呼ばれる', () => {
    render(<PaneHeader {...defaultProps} />);
    fireEvent.click(screen.getByTitle('Split Right'));
    expect(defaultProps.onSplitHorizontal).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTitle('Split Down'));
    expect(defaultProps.onSplitVertical).toHaveBeenCalledTimes(1);
  });

  it('閉じるボタンをクリックするとコールバックが呼ばれる', () => {
    render(<PaneHeader {...defaultProps} />);
    fireEvent.click(screen.getByTitle('Close Pane'));
    expect(defaultProps.onClosePane).toHaveBeenCalledTimes(1);
  });

  it('isSinglePane が true の場合、閉じるボタンが表示されない', () => {
    render(<PaneHeader {...defaultProps} isSinglePane={true} />);
    expect(screen.queryByTitle('Close Pane')).not.toBeInTheDocument();
  });

  it('ヘッダーをクリックすると onActivate が呼ばれる', () => {
    const { container } = render(<PaneHeader {...defaultProps} />);
    fireEvent.mouseDown(container.querySelector('.pane-header')!);
    expect(defaultProps.onActivate).toHaveBeenCalledTimes(1);
  });
});
