import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { TabBar } from '../../../web/components/TabBar';
import type { PanelState, CircuitRef } from '../../../web/types/circuit';

const makePanels = (count: number): PanelState[] =>
  Array.from({ length: count }, (_, i) => ({
    kind: 'circuit' as const,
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

  it('アクティブタブの選択ボタンに aria-current がつく', () => {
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
    expect(tab2).toHaveAttribute('aria-current', 'true');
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

    const closeButtons = screen.getAllByRole('button', { name: /を閉じる$/ });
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

    expect(screen.getAllByRole('button', { name: /を閉じる$/ })).toHaveLength(
      1
    );
  });

  it('Main タブにだけ ★ がつく', () => {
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
    expect(within(mainTab).getByText('★')).toBeDefined();

    const subTab = screen.getByText('Circuit 2').closest('button')!;
    expect(within(subTab).queryByText('★')).toBeNull();
  });

  it('activePanelId が null のとき、どのタブにも aria-current がつかない', () => {
    const panels = makePanels(2);
    render(
      <TabBar
        panels={panels}
        activePanelId={null}
        onTabSelect={vi.fn()}
        onTabClose={vi.fn()}
      />
    );

    expect(screen.getAllByRole('button').length).toBeGreaterThan(0);
    expect(document.querySelector('[aria-current]')).toBeNull();
  });
});

describe('TabBar（コンソールタブ）', () => {
  it('コンソールタブは ▣ と表示名を出し、問題があれば ⚠ を出す', () => {
    const panels: PanelState[] = [
      { kind: 'console', id: 'k', consoleRef: { name: 'c' }, mode: 'edit' },
    ];
    render(
      <TabBar
        panels={panels}
        activePanelId="k"
        onTabSelect={vi.fn()}
        onTabClose={vi.fn()}
        consoleName={() => '入力パネル'}
        consoleHasProblem={() => true}
      />
    );
    const nav = screen.getByRole('navigation', { name: '開いているタブ' });
    expect(within(nav).getByRole('img', { name: 'コンソール' })).toBeDefined();
    expect(within(nav).getByText('入力パネル')).toBeDefined();
    expect(within(nav).getAllByRole('img')).toHaveLength(2);
  });
});
