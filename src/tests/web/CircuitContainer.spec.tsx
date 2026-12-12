import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { describe, it, expect, vi } from 'vitest';

// WasmSimulatorFactory は実ライブラリ（WASM）をロードするため、
// スタブファクトリに差し替える
vi.mock('../../web/services/wasmSimulatorFactory', () => {
  class StubSimulatorFactory {
    create(): null {
      return null;
    }
  }
  return { WasmSimulatorFactory: StubSimulatorFactory };
});

// PaneContainer はグリッド描画・ResizeObserver に依存するため、
// 本テストでは受け取った props を記録するだけのダミーに置き換える
// （グリッドクリック時に呼ばれるコールバックを直接呼び出して検証する）
let mockPaneProps: PaneContainerProps | null = null;
vi.mock('../../web/containers/PaneContainer', () => ({
  PaneContainer: (props: PaneContainerProps): React.ReactNode => {
    mockPaneProps = props;
    return <div data-testid="pane-container-stub" />;
  },
}));

import { CircuitContainer } from '../../web/containers/CircuitContainer';
import {
  panelsAtom,
  activePanelIdAtom,
  createDefaultPanel,
} from '../../web/stores/panelAtom';
import { projectAtom } from '../../web/stores/projectAtom';
import type { PanelState } from '../../web/types/circuit';
import type { PaneContainerProps } from '../../web/containers/PaneContainer';
import {
  editorModeAtom,
  placementTargetAtom,
} from '../../web/stores/editorAtom';
import type { WasmCircuitInput } from '../../web/libs/lgcell2-core/lgcell2_core';

/** サブ回路タブをアクティブにした store を作る */
function setupSubCircuitStore(
  project: WasmCircuitInput,
  subId: string
): ReturnType<typeof createStore> {
  const store = createStore();
  store.set(projectAtom, project);
  const subPanel: PanelState = {
    ...createDefaultPanel(() => 'sub-panel-id'),
    circuitRef: { main: false, id: subId },
  };
  store.set(panelsAtom, [createDefaultPanel(), subPanel]);
  store.set(activePanelIdAtom, subPanel.id);
  return store;
}

class StubResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver =
  StubResizeObserver as unknown as typeof ResizeObserver;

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

  describe('サブ回路のポート配置', () => {
    const project: WasmCircuitInput = {
      wires: [],
      sub_circuits: new Map([
        [
          'Sub1',
          {
            wires: [],
            sub_input: [
              [0, 0],
              [0, 1],
            ],
            sub_output: [[3, 0]],
          },
        ],
      ]),
    };

    it('onPlaceInputPort で入力ポート列がクリック位置を先頭に再配置される', () => {
      const store = setupSubCircuitStore(project, 'Sub1');
      render(<CircuitContainer />, { wrapper: createWrapper(store) });

      act(() => {
        mockPaneProps!.onPlaceInputPort!({ x: 1, y: 5 });
      });

      const sub = store.get(projectAtom).sub_circuits!.get('Sub1')!;
      expect(sub.sub_input).toEqual([
        [1, 5],
        [1, 6],
      ]);
      expect(sub.sub_output).toEqual([[3, 0]]);
    });

    it('onPlaceOutputPort で出力ポート列が再配置される', () => {
      const store = setupSubCircuitStore(project, 'Sub1');
      render(<CircuitContainer />, { wrapper: createWrapper(store) });

      act(() => {
        mockPaneProps!.onPlaceOutputPort!({ x: 5, y: 2 });
      });

      const sub = store.get(projectAtom).sub_circuits!.get('Sub1')!;
      expect(sub.sub_output).toEqual([[5, 2]]);
    });

    it('入力ポートより左に出力ポートを置こうとするとエラーを表示し更新しない', () => {
      const store = setupSubCircuitStore(project, 'Sub1');
      render(<CircuitContainer />, { wrapper: createWrapper(store) });

      act(() => {
        mockPaneProps!.onPlaceOutputPort!({ x: 0, y: 2 });
      });

      expect(
        screen.getByText('出力ポートは入力ポートより右に配置してください')
      ).toBeDefined();
      const sub = store.get(projectAtom).sub_circuits!.get('Sub1')!;
      expect(sub.sub_output).toEqual([[3, 0]]);
    });

    it('Main 回路がアクティブなときは何もしない', () => {
      const store = createStore();
      store.set(projectAtom, project);
      render(<CircuitContainer />, { wrapper: createWrapper(store) });

      act(() => {
        mockPaneProps!.onPlaceInputPort!({ x: 1, y: 5 });
      });

      expect(store.get(projectAtom)).toBe(project);
    });
  });

  describe('モジュール配置の循環参照チェック', () => {
    // A は B をモジュールとして含む
    const project: WasmCircuitInput = {
      wires: [],
      sub_circuits: new Map([
        [
          'A',
          {
            wires: [],
            modules: [
              { sub_circuit: 'B', input: [[10, 0]], output: [[12, 0]] },
            ],
            sub_input: [[0, 0]],
            sub_output: [[2, 0]],
          },
        ],
        ['B', { wires: [], sub_input: [[0, 0]], sub_output: [[2, 0]] }],
      ]),
    };

    it('B の中に A を配置しようとすると循環参照エラーになる', () => {
      const store = setupSubCircuitStore(project, 'B');
      store.set(editorModeAtom, 'place-sub');
      render(<CircuitContainer />, { wrapper: createWrapper(store) });
      act(() => {
        store.set(placementTargetAtom, 'A');
      });

      act(() => {
        mockPaneProps!.onPlaceModule!({ x: 5, y: 5 });
      });

      expect(
        screen.getByText('循環参照になるため配置できません')
      ).toBeDefined();
      expect(
        store.get(projectAtom).sub_circuits!.get('B')!.modules ?? []
      ).toHaveLength(0);
    });

    it('自分自身を配置しようとすると循環参照エラーになる', () => {
      const store = setupSubCircuitStore(project, 'B');
      store.set(editorModeAtom, 'place-sub');
      render(<CircuitContainer />, { wrapper: createWrapper(store) });
      act(() => {
        store.set(placementTargetAtom, 'B');
      });

      act(() => {
        mockPaneProps!.onPlaceModule!({ x: 5, y: 5 });
      });

      expect(
        screen.getByText('循環参照になるため配置できません')
      ).toBeDefined();
    });

    it('循環しない配置（A の中に B）は成功する', () => {
      const store = setupSubCircuitStore(project, 'A');
      store.set(editorModeAtom, 'place-sub');
      render(<CircuitContainer />, { wrapper: createWrapper(store) });
      act(() => {
        store.set(placementTargetAtom, 'B');
      });

      act(() => {
        mockPaneProps!.onPlaceModule!({ x: 20, y: 5 });
      });

      expect(
        store.get(projectAtom).sub_circuits!.get('A')!.modules
      ).toHaveLength(2);
    });
  });
});
