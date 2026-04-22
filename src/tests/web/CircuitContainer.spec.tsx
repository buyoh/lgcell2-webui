import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Provider, createStore } from 'jotai';

// WasmSimulatorFactory は実ライブラリ（WASM）をロードするため、
// スタブファクトリに差し替える
jest.mock('../../web/services/wasmSimulatorFactory', () => {
  class StubSimulatorFactory {
    create(): null {
      return null;
    }
  }
  return { WasmSimulatorFactory: StubSimulatorFactory };
});

// PaneContainer はグリッド描画・ResizeObserver に依存するため、
// 本テストでは単純なダミーに置き換える
jest.mock('../../web/containers/PaneContainer', () => ({
  PaneContainer: (): React.ReactNode => (
    <div data-testid="pane-container-stub" />
  ),
}));

import { CircuitContainer } from '../../web/containers/CircuitContainer';
import {
  panelsAtom,
  activePanelIdAtom,
  createDefaultPanel,
} from '../../web/stores/panelAtom';
import { projectAtom } from '../../web/stores/projectAtom';
import type { PanelState } from '../../web/types/circuit';

class StubResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
global.ResizeObserver = StubResizeObserver as unknown as typeof ResizeObserver;

function createWrapper(
  store: ReturnType<typeof createStore>
): React.ComponentType<React.PropsWithChildren> {
  return function Wrapper({
    children,
  }: React.PropsWithChildren): React.ReactNode {
    return <Provider store={store}>{children}</Provider>;
  };
}

describe('CircuitContainer', () => {
  it('Main 回路がアクティブなときは Input Port / Output Port ボタンが表示されない', () => {
    const store = createStore();
    render(<CircuitContainer />, { wrapper: createWrapper(store) });

    expect(screen.queryByText('Input Port')).toBeNull();
    expect(screen.queryByText('Output Port')).toBeNull();
  });

  it('サブ回路タブがアクティブなときは Input Port / Output Port ボタンが表示される', () => {
    const store = createStore();
    // サブ回路を projectAtom に追加
    store.set(projectAtom, {
      wires: [],
      sub_circuits: new Map([
        ['Sub1', { wires: [], sub_input: [[0, 0]], sub_output: [[2, 0]] }],
      ]),
    });
    // サブ回路タブをアクティブにする
    const subPanel: PanelState = {
      id: 'sub-panel-id',
      circuitRef: { main: false, id: 'Sub1' },
      viewportOffset: { x: 0, y: 0 },
      cellSize: 60,
    };
    store.set(panelsAtom, [createDefaultPanel(), subPanel]);
    store.set(activePanelIdAtom, subPanel.id);

    render(<CircuitContainer />, { wrapper: createWrapper(store) });

    expect(screen.getByText('Input Port')).toBeDefined();
    expect(screen.getByText('Output Port')).toBeDefined();
  });

  it('CreateSubCircuitDialog の送信で指定した入出力ポート数でサブ回路が追加される', () => {
    const store = createStore();
    render(<CircuitContainer />, { wrapper: createWrapper(store) });

    // サブ回路追加ボタンを開く
    const addButton = screen.getByText('+ 追加');
    act(() => {
      fireEvent.click(addButton);
    });

    // 識別子入力
    const nameInput = screen.getByRole('textbox');
    fireEvent.change(nameInput, { target: { value: 'MySub' } });

    // 入力・出力ポート数
    const numberInputs = screen.getAllByRole('spinbutton');
    // 0: 入力ポート数, 1: 出力ポート数（Toolbar の Size 入力より前に CircuitContainer 下に描画される想定だが
    // 実際にはダイアログが最後にレンダリングされるため、ダイアログ内の入力はダイアログ open 後に追加される）
    // ダイアログ内は number input が 2 つ（Toolbar の Size も number input なので、ここでは末尾 2 つ）
    const dialogInputs = numberInputs.slice(-2);
    fireEvent.change(dialogInputs[0], { target: { value: '3' } });
    fireEvent.change(dialogInputs[1], { target: { value: '2' } });

    // 送信
    act(() => {
      fireEvent.click(screen.getByText('追加'));
    });

    const project = store.get(projectAtom);
    const sub = project.sub_circuits?.get('MySub');
    expect(sub).toBeDefined();
    expect(sub!.sub_input).toHaveLength(3);
    expect(sub!.sub_output).toHaveLength(2);
  });
});
