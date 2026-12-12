import React from 'react';
import { render, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ErrorPopup } from '../../../web/components/ErrorPopup';

describe('ErrorPopup', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('message が表示される', () => {
    const onClose = vi.fn();
    const { getByText } = render(
      <ErrorPopup message="Test error message" onClose={onClose} />
    );
    expect(getByText('Test error message')).toBeInTheDocument();
  });

  it('× ボタンで onClose が呼ばれる', () => {
    const onClose = vi.fn();
    const { getByText } = render(
      <ErrorPopup message="Error" onClose={onClose} />
    );
    getByText('×').click();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('3秒後に自動的に onClose が呼ばれる', () => {
    const onClose = vi.fn();
    render(<ErrorPopup message="Error" onClose={onClose} />);

    expect(onClose).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('別の onClose で再描画されてもタイマーはリセットされず、3 秒後に最新の onClose が 1 回呼ばれる', () => {
    // 親（CircuitContainer）はインライン関数を渡し、シミュレーション実行中は tick ごとに再描画される。
    // 旧実装は再描画のたびにタイマーがリセットされ、エラー表示が自動で閉じなかった
    const first = vi.fn();
    const { rerender } = render(<ErrorPopup message="Error" onClose={first} />);
    const latest = vi.fn();
    for (let i = 0; i < 3; i++) {
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      rerender(<ErrorPopup message="Error" onClose={latest} />);
    }

    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
  });

  it('アンマウント時にタイマーがクリアされる', () => {
    const onClose = vi.fn();
    const { unmount } = render(
      <ErrorPopup message="Error" onClose={onClose} />
    );

    unmount();

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(onClose).not.toHaveBeenCalled();
  });
});
