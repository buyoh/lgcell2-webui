import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { TabBar } from '../../web/components/TabBar';
import type { PanelState, CircuitRef } from '../../web/types/circuit';

const makePanels = (count: number): PanelState[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `panel-${i + 1}`,
    circuitRef: i === 0
      ? { main: true } as CircuitRef
      : { main: false, id: `Circuit ${i + 1}` } as CircuitRef,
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
        onTabSelect={jest.fn()}
        onTabAdd={jest.fn()}
        onTabClose={jest.fn()}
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
        onTabSelect={jest.fn()}
        onTabAdd={jest.fn()}
        onTabClose={jest.fn()}
      />
    );

    const tab2 = screen.getByText('Circuit 2').closest('button')!;
    expect(tab2.className).toContain('tab-bar__tab--active');
  });

  it('タブクリックで onTabSelect が呼ばれる', () => {
    const panels = makePanels(2);
    const onTabSelect = jest.fn();
    render(
      <TabBar
        panels={panels}
        activePanelId="panel-1"
        onTabSelect={onTabSelect}
        onTabAdd={jest.fn()}
        onTabClose={jest.fn()}
      />
    );

    fireEvent.click(screen.getByText('Circuit 2').closest('button')!);
    expect(onTabSelect).toHaveBeenCalledWith('panel-2');
  });

  it('+ボタンクリックで onTabAdd が呼ばれる', () => {
    const panels = makePanels(1);
    const onTabAdd = jest.fn();
    render(
      <TabBar
        panels={panels}
        activePanelId="panel-1"
        onTabSelect={jest.fn()}
        onTabAdd={onTabAdd}
        onTabClose={jest.fn()}
      />
    );

    fireEvent.click(screen.getByText('+'));
    expect(onTabAdd).toHaveBeenCalledTimes(1);
  });

  it('パネルが複数あるとき、×ボタンクリックで onTabClose が呼ばれる', () => {
    const panels = makePanels(2);
    const onTabClose = jest.fn();
    render(
      <TabBar
        panels={panels}
        activePanelId="panel-1"
        onTabSelect={jest.fn()}
        onTabAdd={jest.fn()}
        onTabClose={onTabClose}
      />
    );

    const closeButtons = screen.getAllByText('×');
    fireEvent.click(closeButtons[0]);
    expect(onTabClose).toHaveBeenCalledWith('panel-1');
  });

  it('パネルが1つのとき、×ボタンが表示されない', () => {
    const panels = makePanels(1);
    render(
      <TabBar
        panels={panels}
        activePanelId="panel-1"
        onTabSelect={jest.fn()}
        onTabAdd={jest.fn()}
        onTabClose={jest.fn()}
      />
    );

    expect(screen.queryAllByText('×')).toHaveLength(0);
  });
});
