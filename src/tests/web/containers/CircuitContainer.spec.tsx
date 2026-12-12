import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import { CircuitContainer } from '../../../web/containers/CircuitContainer';
import {
  panelsAtom,
  activePanelIdAtom,
  createDefaultPanel,
} from '../../../web/stores/panelAtom';
import { projectAtom } from '../../../web/stores/projectAtom';
import type { EditorMode, PanelState } from '../../../web/types/circuit';
import type { ISimulatorFactory } from '../../../web/services/simulationService';
import {
  editorModeAtom,
  placementTargetAtom,
} from '../../../web/stores/editorAtom';
import type { WasmCircuitInput } from '../../../web/libs/lgcell2-core/lgcell2_core';

/** シミュレータを生成しないスタブファクトリ（本テストはシミュレーションを扱わない） */
class NullSimulatorFactory implements ISimulatorFactory {
  create(): null {
    return null;
  }
}

/**
 * 観測開始時に固定サイズを通知する ResizeObserver スタブ。
 * jsdom では要素のサイズが 0 になり、グリッドの可視範囲が原点付近の数セルに限られる。
 * テストでクリックしたいセル（x: 0〜20, y: 0〜6 程度）が描画されるだけの広さを通知する。
 * 実物はコールバックを非同期に呼ぶが、このスタブは observe の中で同期的に呼ぶ
 * （render の act 内で状態更新が完了し、描画直後にセルをクリックできる）
 */
class FixedSizeResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe(target: Element): void {
    const entry = {
      target,
      contentRect: { width: 2000, height: 1000 },
    } as unknown as ResizeObserverEntry;
    this.callback([entry], this as unknown as ResizeObserver);
  }
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver =
  FixedSizeResizeObserver as unknown as typeof ResizeObserver;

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

function createWrapper(
  store: ReturnType<typeof createStore>
): React.ComponentType<React.PropsWithChildren> {
  return function Wrapper({
    children,
  }: React.PropsWithChildren): React.ReactNode {
    return <Provider store={store}>{children}</Provider>;
  };
}

function renderContainer(store: ReturnType<typeof createStore>): void {
  render(<CircuitContainer simulatorFactory={new NullSimulatorFactory()} />, {
    wrapper: createWrapper(store),
  });
}

/** グリッド座標 (gx, gy) のセルをクリックする（GridCells の当たり判定 rect を使う） */
function clickCell(gx: number, gy: number): void {
  const hit = document.querySelector(`[data-cell="${gx},${gy}"]`);
  expect(hit).not.toBeNull();
  fireEvent.click(hit!);
}

/** 編集モードを設定した store を返す */
function withMode(
  store: ReturnType<typeof createStore>,
  mode: EditorMode
): ReturnType<typeof createStore> {
  store.set(editorModeAtom, mode);
  return store;
}

describe('CircuitContainer', () => {
  it('Main 回路がアクティブなときは Input Port / Output Port ボタンが表示されない', () => {
    const store = createStore();
    renderContainer(store);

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

    renderContainer(store);

    expect(screen.getByText('Input Port')).toBeDefined();
    expect(screen.getByText('Output Port')).toBeDefined();
  });

  it('CreateSubCircuitDialog の送信で指定した入出力ポート数でサブ回路が追加される', () => {
    const store = createStore();
    renderContainer(store);

    // サブ回路追加ボタンを開く
    const addButton = screen.getByText('+ 追加');
    act(() => {
      fireEvent.click(addButton);
    });

    // 識別子入力
    const nameInput = screen.getByRole('textbox');
    fireEvent.change(nameInput, { target: { value: 'MySub' } });

    // 入力・出力ポート数（ラベルで特定する）
    fireEvent.change(screen.getByLabelText('入力ポート数:'), {
      target: { value: '3' },
    });
    fireEvent.change(screen.getByLabelText('出力ポート数:'), {
      target: { value: '2' },
    });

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

    it('入力ポート配置モードでセルをクリックすると、入力ポート列がクリック位置を先頭に再配置される', () => {
      const store = withMode(
        setupSubCircuitStore(project, 'Sub1'),
        'place-input-port'
      );
      renderContainer(store);

      clickCell(1, 5);

      const sub = store.get(projectAtom).sub_circuits!.get('Sub1')!;
      expect(sub.sub_input).toEqual([
        [1, 5],
        [1, 6],
      ]);
      expect(sub.sub_output).toEqual([[3, 0]]);
    });

    it('出力ポート配置モードでセルをクリックすると、出力ポート列が再配置される', () => {
      const store = withMode(
        setupSubCircuitStore(project, 'Sub1'),
        'place-output-port'
      );
      renderContainer(store);

      clickCell(5, 2);

      const sub = store.get(projectAtom).sub_circuits!.get('Sub1')!;
      expect(sub.sub_output).toEqual([[5, 2]]);
    });

    it('入力ポートより左に出力ポートを置こうとするとエラーを表示し更新しない', () => {
      const store = withMode(
        setupSubCircuitStore(project, 'Sub1'),
        'place-output-port'
      );
      renderContainer(store);

      clickCell(0, 2);

      expect(
        screen.getByText('出力ポートは入力ポートより右に配置してください')
      ).toBeDefined();
      const sub = store.get(projectAtom).sub_circuits!.get('Sub1')!;
      expect(sub.sub_output).toEqual([[3, 0]]);
    });

    // クリックが CircuitContainer のハンドラまで届くことは上の再配置テストで確認している。
    // ここでは Main 回路のときにハンドラが何もしないことを確認する
    it('Main 回路がアクティブなときは何もしない', () => {
      const store = withMode(createStore(), 'place-input-port');
      store.set(projectAtom, project);
      renderContainer(store);

      clickCell(1, 5);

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
      const store = withMode(setupSubCircuitStore(project, 'B'), 'place-sub');
      renderContainer(store);
      act(() => {
        store.set(placementTargetAtom, 'A');
      });

      clickCell(5, 5);

      expect(
        screen.getByText('循環参照になるため配置できません')
      ).toBeDefined();
      expect(
        store.get(projectAtom).sub_circuits!.get('B')!.modules ?? []
      ).toHaveLength(0);
    });

    it('自分自身を配置しようとすると循環参照エラーになる', () => {
      const store = withMode(setupSubCircuitStore(project, 'B'), 'place-sub');
      renderContainer(store);
      act(() => {
        store.set(placementTargetAtom, 'B');
      });

      clickCell(5, 5);

      expect(
        screen.getByText('循環参照になるため配置できません')
      ).toBeDefined();
    });

    it('循環しない配置（A の中に B）は成功する', () => {
      const store = withMode(setupSubCircuitStore(project, 'A'), 'place-sub');
      renderContainer(store);
      act(() => {
        store.set(placementTargetAtom, 'B');
      });

      clickCell(20, 5);

      expect(
        store.get(projectAtom).sub_circuits!.get('A')!.modules
      ).toHaveLength(2);
    });
  });
});
