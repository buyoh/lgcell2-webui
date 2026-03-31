import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { SplitView } from '../../web/components/SplitView';
import type { LayoutNode, PaneNode, SplitNode } from '../../web/types/circuit';

describe('SplitView', () => {
  const renderPane = (panelId: string) => (
    <div data-testid={`pane-${panelId}`}>{panelId}</div>
  );

  it('単一ペインをレンダリングする', () => {
    const layout: PaneNode = { type: 'pane', panelId: 'p1' };
    render(<SplitView layout={layout} renderPane={renderPane} />);
    expect(screen.getByTestId('pane-p1')).toBeInTheDocument();
  });

  it('水平分割で2つのペインをレンダリングする', () => {
    const layout: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: { type: 'pane', panelId: 'p2' },
    };
    render(<SplitView layout={layout} renderPane={renderPane} />);
    expect(screen.getByTestId('pane-p1')).toBeInTheDocument();
    expect(screen.getByTestId('pane-p2')).toBeInTheDocument();
  });

  it('垂直分割で2つのペインをレンダリングする', () => {
    const layout: SplitNode = {
      type: 'split',
      direction: 'vertical',
      ratio: 0.4,
      first: { type: 'pane', panelId: 'a' },
      second: { type: 'pane', panelId: 'b' },
    };
    render(<SplitView layout={layout} renderPane={renderPane} />);
    expect(screen.getByTestId('pane-a')).toBeInTheDocument();
    expect(screen.getByTestId('pane-b')).toBeInTheDocument();
  });

  it('ネストされた分割をレンダリングする', () => {
    const layout: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: {
        type: 'split',
        direction: 'vertical',
        ratio: 0.5,
        first: { type: 'pane', panelId: 'p2' },
        second: { type: 'pane', panelId: 'p3' },
      },
    };
    render(<SplitView layout={layout} renderPane={renderPane} />);
    expect(screen.getByTestId('pane-p1')).toBeInTheDocument();
    expect(screen.getByTestId('pane-p2')).toBeInTheDocument();
    expect(screen.getByTestId('pane-p3')).toBeInTheDocument();
  });

  it('ドラッグハンドルが表示される', () => {
    const layout: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: { type: 'pane', panelId: 'p2' },
    };
    const { container } = render(<SplitView layout={layout} renderPane={renderPane} />);
    expect(container.querySelector('.split-view__handle')).toBeInTheDocument();
  });

  describe('ドラッグ操作', () => {
    const splitLayout: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: { type: 'pane', panelId: 'p1' },
      second: { type: 'pane', panelId: 'p2' },
    };

    it('ドラッグ中にハンドルにdraggingクラスが付与される', () => {
      const { container } = render(
        <SplitView layout={splitLayout} renderPane={renderPane} />
      );
      const handle = container.querySelector('.split-view__handle')!;

      fireEvent.mouseDown(handle);
      expect(handle.classList.contains('split-view__handle--dragging')).toBe(true);

      fireEvent.mouseUp(window);
      expect(handle.classList.contains('split-view__handle--dragging')).toBe(false);
    });

    it('ドラッグ完了時にonRatioChangeが呼ばれる', () => {
      const onRatioChange = jest.fn();
      const { container } = render(
        <SplitView layout={splitLayout} renderPane={renderPane} onRatioChange={onRatioChange} />
      );
      const handle = container.querySelector('.split-view__handle')!;
      const containerEl = container.querySelector('.split-view__container')!;

      // getBoundingClientRect をモック
      jest.spyOn(containerEl, 'getBoundingClientRect').mockReturnValue({
        left: 0, top: 0, width: 1000, height: 500,
        right: 1000, bottom: 500, x: 0, y: 0, toJSON: () => {},
      });

      fireEvent.mouseDown(handle);
      fireEvent.mouseMove(window, { clientX: 300, clientY: 250 });
      fireEvent.mouseUp(window);

      expect(onRatioChange).toHaveBeenCalledWith('p1', 0.3);
    });

    it('ドラッグ中にmousemoveでリスナーが再登録されない（useRefによる最適化の確認）', () => {
      const onRatioChange = jest.fn();
      const { container } = render(
        <SplitView layout={splitLayout} renderPane={renderPane} onRatioChange={onRatioChange} />
      );
      const handle = container.querySelector('.split-view__handle')!;
      const containerEl = container.querySelector('.split-view__container')!;

      jest.spyOn(containerEl, 'getBoundingClientRect').mockReturnValue({
        left: 0, top: 0, width: 1000, height: 500,
        right: 1000, bottom: 500, x: 0, y: 0, toJSON: () => {},
      });

      const addSpy = jest.spyOn(window, 'addEventListener');
      const removeSpy = jest.spyOn(window, 'removeEventListener');

      fireEvent.mouseDown(handle);

      // ドラッグ開始時の addEventListener の呼び出し回数を記録
      const addCountAfterStart = addSpy.mock.calls.filter(
        ([type]) => type === 'mousemove' || type === 'mouseup'
      ).length;
      const removeCountAfterStart = removeSpy.mock.calls.filter(
        ([type]) => type === 'mousemove' || type === 'mouseup'
      ).length;

      // 複数回 mousemove を発火
      fireEvent.mouseMove(window, { clientX: 300, clientY: 250 });
      fireEvent.mouseMove(window, { clientX: 400, clientY: 250 });
      fireEvent.mouseMove(window, { clientX: 500, clientY: 250 });

      // mousemove 後にリスナーが追加で再登録されていないことを確認
      const addCountAfterMoves = addSpy.mock.calls.filter(
        ([type]) => type === 'mousemove' || type === 'mouseup'
      ).length;
      const removeCountAfterMoves = removeSpy.mock.calls.filter(
        ([type]) => type === 'mousemove' || type === 'mouseup'
      ).length;

      expect(addCountAfterMoves).toBe(addCountAfterStart);
      expect(removeCountAfterMoves).toBe(removeCountAfterStart);

      fireEvent.mouseUp(window);

      // mouseup 後に最終的な ratio で onRatioChange が呼ばれる
      expect(onRatioChange).toHaveBeenCalledWith('p1', 0.5);

      addSpy.mockRestore();
      removeSpy.mockRestore();
    });

    it('ratioが0.1〜0.9の範囲にクランプされる', () => {
      const onRatioChange = jest.fn();
      const { container } = render(
        <SplitView layout={splitLayout} renderPane={renderPane} onRatioChange={onRatioChange} />
      );
      const handle = container.querySelector('.split-view__handle')!;
      const containerEl = container.querySelector('.split-view__container')!;

      jest.spyOn(containerEl, 'getBoundingClientRect').mockReturnValue({
        left: 0, top: 0, width: 1000, height: 500,
        right: 1000, bottom: 500, x: 0, y: 0, toJSON: () => {},
      });

      // 左端を超えてドラッグ → 0.1 にクランプ
      fireEvent.mouseDown(handle);
      fireEvent.mouseMove(window, { clientX: 0, clientY: 250 });
      fireEvent.mouseUp(window);
      expect(onRatioChange).toHaveBeenCalledWith('p1', 0.1);

      onRatioChange.mockClear();

      // 右端を超えてドラッグ → 0.9 にクランプ
      fireEvent.mouseDown(handle);
      fireEvent.mouseMove(window, { clientX: 1000, clientY: 250 });
      fireEvent.mouseUp(window);
      expect(onRatioChange).toHaveBeenCalledWith('p1', 0.9);
    });
  });
});
