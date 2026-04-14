import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { CircuitListSidebar } from '../../web/components/CircuitListSidebar';
import type { CircuitRef, SubCircuitRef } from '../../web/types/circuit';

const mainRef: CircuitRef = { main: true };
const sub1: CircuitRef = { main: false, id: 'sub1' };
const sub2: CircuitRef = { main: false, id: 'sub2' };

describe('CircuitListSidebar', () => {
  it('回路一覧が表示される', () => {
    render(
      <CircuitListSidebar
        circuitRefs={[mainRef, sub1, sub2]}
        activeCircuitRef={mainRef}
        openCircuitRefs={[mainRef]}
        onCircuitSelect={jest.fn()}
        onAddSubCircuit={jest.fn()}
        onDeleteSubCircuit={jest.fn()}
      />
    );

    expect(screen.getByText('Main', { exact: false })).toBeDefined();
    expect(screen.getByText('sub1')).toBeDefined();
    expect(screen.getByText('sub2')).toBeDefined();
  });

  it('アクティブな回路に --active クラスがつく', () => {
    render(
      <CircuitListSidebar
        circuitRefs={[mainRef, sub1]}
        activeCircuitRef={sub1}
        openCircuitRefs={[sub1]}
        onCircuitSelect={jest.fn()}
        onAddSubCircuit={jest.fn()}
        onDeleteSubCircuit={jest.fn()}
      />
    );

    const items = document.querySelectorAll('.circuit-list-sidebar__item');
    expect(items[0].className).not.toContain('--active');
    expect(items[1].className).toContain('--active');
  });

  it('開いているタブに ● が表示される', () => {
    render(
      <CircuitListSidebar
        circuitRefs={[mainRef, sub1, sub2]}
        activeCircuitRef={mainRef}
        openCircuitRefs={[mainRef, sub2]}
        onCircuitSelect={jest.fn()}
        onAddSubCircuit={jest.fn()}
        onDeleteSubCircuit={jest.fn()}
      />
    );

    const indicators = screen.getAllByText('●');
    expect(indicators).toHaveLength(2);
  });

  it('回路クリックで onCircuitSelect が呼ばれる', () => {
    const onCircuitSelect = jest.fn();
    render(
      <CircuitListSidebar
        circuitRefs={[mainRef, sub1]}
        activeCircuitRef={mainRef}
        openCircuitRefs={[mainRef]}
        onCircuitSelect={onCircuitSelect}
        onAddSubCircuit={jest.fn()}
        onDeleteSubCircuit={jest.fn()}
      />
    );

    fireEvent.click(screen.getByText('sub1'));
    expect(onCircuitSelect).toHaveBeenCalledWith(sub1);
  });

  it('サブ回路の × クリックで onDeleteSubCircuit が呼ばれる', () => {
    const onDeleteSubCircuit = jest.fn();
    render(
      <CircuitListSidebar
        circuitRefs={[mainRef, sub1]}
        activeCircuitRef={mainRef}
        openCircuitRefs={[mainRef]}
        onCircuitSelect={jest.fn()}
        onAddSubCircuit={jest.fn()}
        onDeleteSubCircuit={onDeleteSubCircuit}
      />
    );

    const deleteButtons = document.querySelectorAll(
      '.circuit-list-sidebar__item-delete'
    );
    expect(deleteButtons).toHaveLength(1);
    fireEvent.click(deleteButtons[0]);
    expect(onDeleteSubCircuit).toHaveBeenCalledWith(sub1);
  });

  it('Main 回路には削除ボタンが表示されない', () => {
    render(
      <CircuitListSidebar
        circuitRefs={[mainRef]}
        activeCircuitRef={mainRef}
        openCircuitRefs={[mainRef]}
        onCircuitSelect={jest.fn()}
        onAddSubCircuit={jest.fn()}
        onDeleteSubCircuit={jest.fn()}
      />
    );

    const deleteButtons = document.querySelectorAll(
      '.circuit-list-sidebar__item-delete'
    );
    expect(deleteButtons).toHaveLength(0);
  });

  it('「+ 追加」ボタンクリックで onAddSubCircuit が呼ばれる', () => {
    const onAddSubCircuit = jest.fn();
    render(
      <CircuitListSidebar
        circuitRefs={[mainRef]}
        activeCircuitRef={mainRef}
        openCircuitRefs={[mainRef]}
        onCircuitSelect={jest.fn()}
        onAddSubCircuit={onAddSubCircuit}
        onDeleteSubCircuit={jest.fn()}
      />
    );

    fireEvent.click(screen.getByText('+ 追加'));
    expect(onAddSubCircuit).toHaveBeenCalledTimes(1);
  });
});
