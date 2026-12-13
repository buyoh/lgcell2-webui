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
import {
  editorModeAtom,
  partKindAtom,
  placementTargetAtom,
} from '../../../web/stores/editorAtom';
import { viewSelectedCellsAtom } from '../../../web/stores/selectionAtom';
import type { CircuitJson } from 'lgcell2-core';
import { failingSimulatorFactory } from '../fixtures/simulator-stub';
import { CircuitValidatorStub } from '../fixtures/circuit-validator-stub';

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
  project: CircuitJson,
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
  render(
    <CircuitContainer
      simulatorFactory={failingSimulatorFactory()}
      circuitValidator={new CircuitValidatorStub()}
    />,
    { wrapper: createWrapper(store) }
  );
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
      defs: { Sub1: { wires: [], in: [[0, 0]], out: [[2, 0]] } },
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
    const sub = project.defs?.MySub;
    expect(sub).toBeDefined();
    expect(sub!.in).toHaveLength(3);
    expect(sub!.out).toHaveLength(2);
  });

  describe('サブ回路のポート配置', () => {
    const project: CircuitJson = {
      wires: [],
      defs: {
        Sub1: {
          wires: [],
          in: [
            [0, 0],
            [0, 1],
          ],
          out: [[3, 0]],
        },
      },
    };

    it('入力ポート配置モードでセルをクリックすると、入力ポート列がクリック位置を先頭に再配置される', () => {
      const store = withMode(
        setupSubCircuitStore(project, 'Sub1'),
        'place-input-port'
      );
      renderContainer(store);

      clickCell(1, 5);

      const sub = store.get(projectAtom).defs!.Sub1;
      expect(sub.in).toEqual([
        [1, 5],
        [1, 6],
      ]);
      expect(sub.out).toEqual([[3, 0]]);
    });

    it('出力ポート配置モードでセルをクリックすると、出力ポート列が再配置される', () => {
      const store = withMode(
        setupSubCircuitStore(project, 'Sub1'),
        'place-output-port'
      );
      renderContainer(store);

      clickCell(5, 2);

      const sub = store.get(projectAtom).defs!.Sub1;
      expect(sub.out).toEqual([[5, 2]]);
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
      const sub = store.get(projectAtom).defs!.Sub1;
      expect(sub.out).toEqual([[3, 0]]);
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
    const project: CircuitJson = {
      wires: [],
      defs: {
        // 出力列を x=30 に置き、中のモジュールと配置先 (20,5) が帯の中に入るようにする
        A: {
          wires: [],
          modules: [{ def: 'B', in: [[10, 0]], out: [[12, 0]] }],
          in: [[0, 0]],
          out: [[30, 0]],
        },
        B: { wires: [], in: [[0, 0]], out: [[2, 0]] },
      },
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
      expect(store.get(projectAtom).defs!.B.modules ?? []).toHaveLength(0);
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

      expect(store.get(projectAtom).defs!.A.modules).toHaveLength(2);
    });
  });

  describe('UI パーツの配置', () => {
    it('ツールバーで UI Part を選んでセルをクリックすると描かれ、もう一度クリックすると消える', () => {
      const store = createStore();
      renderContainer(store);
      fireEvent.click(screen.getByRole('button', { name: 'UI Part' }));

      clickCell(2, 1);
      expect(
        document.querySelector('[data-part="toggle_btn"][data-part-pos="2,1"]')
      ).not.toBeNull();
      expect(store.get(projectAtom).components).toEqual([
        { type: 'toggle_btn', target: [2, 1] },
      ]);

      clickCell(2, 1);
      expect(document.querySelector('[data-part]')).toBeNull();
    });

    it('選んだ種類のパーツを置く', () => {
      const store = withMode(createStore(), 'place-part');
      store.set(partKindAtom, 'cell_light');
      renderContainer(store);

      clickCell(3, 3);

      expect(store.get(projectAtom).components).toEqual([
        { type: 'cell_light', target: [3, 3] },
      ]);
    });

    it('ワイヤの入力があるセルにボタンを置くとエラーを表示し、置かない', () => {
      const store = withMode(createStore(), 'place-part');
      const project: CircuitJson = {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      };
      store.set(projectAtom, project);
      renderContainer(store);

      clickCell(1, 0);

      expect(
        screen.getByText('ボタンのセルにはワイヤを入力できません')
      ).toBeDefined();
      expect(store.get(projectAtom)).toBe(project);
    });

    it('サブ回路のタブでは置けない', () => {
      const project: CircuitJson = {
        wires: [],
        defs: { Sub1: { wires: [], in: [[0, 0]], out: [[3, 0]] } },
      };
      const store = withMode(
        setupSubCircuitStore(project, 'Sub1'),
        'place-part'
      );
      renderContainer(store);

      clickCell(1, 0);

      expect(
        screen.getByText('サブ回路には UI パーツを配置できません')
      ).toBeDefined();
      expect(store.get(projectAtom).defs!.Sub1.components).toBeUndefined();
    });

    it('コンテキストメニューの Delete で、選択したセルの UI パーツが消える（ワイヤのないパーツも）', () => {
      const store = createStore();
      store.set(projectAtom, {
        wires: [],
        components: [
          { type: 'cell_light', target: [1, 1] },
          { type: 'generator', target: [1, 1], pattern: '1' },
          { type: 'push_btn', target: [4, 4] },
        ],
      });
      renderContainer(store);
      // マウント時のモード変更の effect が選択をクリアするので、描画の後で選択する
      act(() => {
        store.set(viewSelectedCellsAtom, [{ x: 1, y: 1 }]);
      });

      fireEvent.contextMenu(document.querySelector('[data-cell="1,1"]')!);
      fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));

      expect(store.get(projectAtom).components).toEqual([
        { type: 'generator', target: [1, 1], pattern: '1' },
        { type: 'push_btn', target: [4, 4] },
      ]);
    });
  });
});
