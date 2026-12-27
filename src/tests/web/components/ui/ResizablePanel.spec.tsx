import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import {
  ResizablePanel,
  RESIZABLE_PANEL_SIDE_CLASS,
} from '../../../../web/components/ui/ResizablePanel';
import type { ResizablePanelProps } from '../../../../web/components/ui/ResizablePanel';

function renderPanel(props: Partial<ResizablePanelProps> = {}) {
  render(
    <ResizablePanel
      side="start"
      initialWidth={200}
      minWidth={100}
      maxWidth={300}
      handleLabel="一覧の幅"
      {...props}
    >
      <div>中身</div>
    </ResizablePanel>
  );
  const handle = screen.getByRole('separator', { name: '一覧の幅' });
  return { handle, panel: handle.parentElement! };
}

describe('ResizablePanel', () => {
  it('初期の幅で表示し、境界を separator として示す', () => {
    const { handle, panel } = renderPanel();
    expect(panel.style.width).toBe('200px');
    expect(handle).toHaveAttribute('aria-orientation', 'vertical');
    expect(handle).toHaveAttribute('aria-valuenow', '200');
    expect(handle).toHaveAttribute('aria-valuemin', '100');
    expect(handle).toHaveAttribute('aria-valuemax', '300');
  });

  it('左側の領域は、境界を右へドラッグすると広がる', () => {
    const { handle, panel } = renderPanel({ side: 'start' });
    fireEvent.pointerDown(handle, { button: 0, clientX: 500 });
    fireEvent.pointerMove(handle, { clientX: 540 });
    expect(panel.style.width).toBe('240px');
    fireEvent.pointerUp(handle, { clientX: 540 });
    // 離した後の移動は無視する
    fireEvent.pointerMove(handle, { clientX: 600 });
    expect(panel.style.width).toBe('240px');
  });

  it('右側の領域は、境界を左へドラッグすると広がる', () => {
    const { handle, panel } = renderPanel({ side: 'end' });
    fireEvent.pointerDown(handle, { button: 0, clientX: 500 });
    fireEvent.pointerMove(handle, { clientX: 470 });
    expect(panel.style.width).toBe('230px');
  });

  it('ドラッグしても最小・最大の幅を超えない', () => {
    const { handle, panel } = renderPanel();
    fireEvent.pointerDown(handle, { button: 0, clientX: 500 });
    fireEvent.pointerMove(handle, { clientX: 1000 });
    expect(panel.style.width).toBe('300px');
    fireEvent.pointerMove(handle, { clientX: 0 });
    expect(panel.style.width).toBe('100px');
  });

  it('pointercancel・capture の喪失でドラッグを終え、別のポインタの移動は無視する', () => {
    const { handle, panel } = renderPanel();
    fireEvent.pointerDown(handle, { button: 0, clientX: 500, pointerId: 1 });
    expect(handle).toHaveAttribute('data-dragging', 'true');
    fireEvent.pointerMove(handle, { clientX: 540, pointerId: 2 });
    expect(panel.style.width).toBe('200px');
    fireEvent.lostPointerCapture(handle, { pointerId: 1 });
    expect(handle).not.toHaveAttribute('data-dragging');
    fireEvent.pointerMove(handle, { clientX: 540, pointerId: 1 });
    expect(panel.style.width).toBe('200px');

    fireEvent.pointerDown(handle, { button: 0, clientX: 500, pointerId: 1 });
    fireEvent.pointerCancel(handle, { pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 540, pointerId: 1 });
    expect(panel.style.width).toBe('200px');
  });

  it('左ボタン以外の押下ではドラッグしない', () => {
    const { handle, panel } = renderPanel();
    fireEvent.pointerDown(handle, { button: 2, clientX: 500 });
    fireEvent.pointerMove(handle, { clientX: 540 });
    expect(panel.style.width).toBe('200px');
  });

  it('矢印キーで幅を変え、Home / End で最小・最大にする', () => {
    const { handle } = renderPanel({ side: 'end' });
    // 右側の領域では ← で広がる（境界が動く向きに合わせる）
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(handle).toHaveAttribute('aria-valuenow', '216');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(handle).toHaveAttribute('aria-valuenow', '200');
    fireEvent.keyDown(handle, { key: 'End' });
    expect(handle).toHaveAttribute('aria-valuenow', '300');
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(handle).toHaveAttribute('aria-valuenow', '300');
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(handle).toHaveAttribute('aria-valuenow', '100');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(handle).toHaveAttribute('aria-valuenow', '100');
  });

  it('側ごとのクラスがすべて定義されている', () => {
    const missing = Object.entries(RESIZABLE_PANEL_SIDE_CLASS).flatMap(
      ([side, className]) => (typeof className === 'string' ? [] : [side])
    );
    expect(missing).toEqual([]);
  });
});
