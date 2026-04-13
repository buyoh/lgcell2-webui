import React from 'react';
import { render, act } from '@testing-library/react';
import { ErrorPopup } from '../../web/components/ErrorPopup';

describe('ErrorPopup', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('message が表示される', () => {
    const onClose = jest.fn();
    const { getByText } = render(
      <ErrorPopup message="Test error message" onClose={onClose} />
    );
    expect(getByText('Test error message')).toBeInTheDocument();
  });

  it('× ボタンで onClose が呼ばれる', () => {
    const onClose = jest.fn();
    const { getByText } = render(
      <ErrorPopup message="Error" onClose={onClose} />
    );
    getByText('×').click();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('3秒後に自動的に onClose が呼ばれる', () => {
    const onClose = jest.fn();
    render(<ErrorPopup message="Error" onClose={onClose} />);

    expect(onClose).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(3000);
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('アンマウント時にタイマーがクリアされる', () => {
    const onClose = jest.fn();
    const { unmount } = render(
      <ErrorPopup message="Error" onClose={onClose} />
    );

    unmount();

    act(() => {
      jest.advanceTimersByTime(3000);
    });

    expect(onClose).not.toHaveBeenCalled();
  });
});
