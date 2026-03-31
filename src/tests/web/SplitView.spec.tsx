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
});
