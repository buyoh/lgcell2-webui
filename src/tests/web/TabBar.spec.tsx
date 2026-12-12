import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { TabBar } from '../../web/components/TabBar';
import type { PanelState, CircuitRef } from '../../web/types/circuit';

const makePanels = (count: number): PanelState[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `panel-${i + 1}`,
    circuitRef:
      i === 0
        ? ({ main: true } as CircuitRef)
        : ({ main: false, id: `Circuit ${i + 1}` } as CircuitRef),
    viewportOffset: { x: 0, y: 0 },
    cellSize: 60,
  }));

describe('TabBar', () => {
  it('パネルの数だけタブが表示される', () => {
    const panels = makePanels(3);
    render(
      <TabBar
        panels={panels}
        activePanelId="panel-1"
        onTabSelect={vi.fn()}
        onTabClose={vi.fn()}
      />
    );

    expect(screen.getByText('Main')).toBeDefined();
    expect(screen.getByText('Circuit 2')).toBeDefined();
    expect(screen.getByText('Circuit 3')).toBeDefined();
  });

  it('アクティブタブに active クラスがつく', () => {
    const panels = makePanels(2);
    render(
      <TabBar
        panels={panels}
        activePanelId="panel-2"
        onTabSelect={vi.fn()}
        onTabClose={vi.fn()}
      />
    );

    const tab2 = screen.getByText('Circuit 2').closest('button')!;
    expect(tab2.className).toContain('tab-bar__tab--active');
  });

  it('タブクリックで onTabSelect が呼ばれる', () => {
    const panels = makePanels(2);
    const onTabSelect = vi.fn();
    render(
      <TabBar
        panels={panels}
        activePanelId="panel-1"
        onTabSelect={onTabSelect}
        onTabClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText('Circuit 2').closest('button')!);
    expect(onTabSelect).toHaveBeenCalledWith('panel-2');
  });

  it('×ボタンクリックで onTabClose が呼ばれる', () => {
    const panels = makePanels(2);
    const onTabClose = vi.fn();
    render(
      <TabBar
        panels={panels}
        activePanelId="panel-1"
        onTabSelect={vi.fn()}
        onTabClose={onTabClose}
      />
    );

    const closeButtons = screen.getAllByText('×');
    fireEvent.click(closeButtons[0]);
    expect(onTabClose).toHaveBeenCalledWith('panel-1');
  });

  it('パネルが1つでも×ボタンが表示される', () => {
    const panels = makePanels(1);
    render(
      <TabBar
        panels={panels}
        activePanelId="panel-1"
        onTabSelect={vi.fn()}
        onTabClose={vi.fn()}
      />
    );

    expect(screen.getAllByText('×')).toHaveLength(1);
  });

  it('Main タブに --main クラスがつく', () => {
    const panels = makePanels(2);
    render(
      <TabBar
        panels={panels}
        activePanelId="panel-1"
        onTabSelect={vi.fn()}
        onTabClose={vi.fn()}
      />
    );

    const mainTab = screen.getByText('Main').closest('button')!;
    expect(mainTab.className).toContain('tab-bar__tab--main');

    const subTab = screen.getByText('Circuit 2').closest('button')!;
    expect(subTab.className).not.toContain('tab-bar__tab--main');
  });

  it('activePanelId が null のとき、active クラスがつかない', () => {
    const panels = makePanels(2);
    render(
      <TabBar
        panels={panels}
        activePanelId={null}
        onTabSelect={vi.fn()}
        onTabClose={vi.fn()}
      />
    );

    const buttons = screen.getAllByRole('button');
    buttons.forEach((btn) => {
      expect(btn.className).not.toContain('tab-bar__tab--active');
    });
  });
});
