import React from 'react';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import { asCircuitPanel } from '../fixtures/panels';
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
import {
  clipboardAtom,
  viewSelectedCellsAtom,
} from '../../../web/stores/selectionAtom';
import { pasteSessionAtom } from '../../../web/stores/paste-atom';
import { helpOpenAtom } from '../../../web/stores/help-atom';
import { keymapPresetIdAtom } from '../../../web/stores/keymap-atom';
import { problemsAtom } from '../../../web/stores/problem-atom';
import type { CircuitProblem } from '../../../web/types/circuit';
import type { CircuitJson } from 'lgcell2-core';
import {
  SimulatorFactoryStub,
  failingSimulatorFactory,
} from '../fixtures/simulator-stub';
import type { ISimulatorFactory } from '../../../web/services/simulationService';
import { CircuitValidatorStub } from '../fixtures/circuit-validator-stub';
import { EDIT_LOCK_MESSAGES } from '../../../web/services/edit-lock-messages';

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

function renderContainer(
  store: ReturnType<typeof createStore>,
  validator: CircuitValidatorStub = new CircuitValidatorStub(),
  factory: ISimulatorFactory = failingSimulatorFactory()
): void {
  render(
    <CircuitContainer
      simulatorFactory={factory}
      circuitValidator={validator}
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
    renderContainer(
      setupSubCircuitStore(
        {
          wires: [],
          defs: { Sub1: { wires: [], in: [[0, 0]], out: [[2, 0]] } },
        },
        'Sub1'
      )
    );

    expect(screen.getByText('Input Port')).toBeDefined();
    expect(screen.getByText('Output Port')).toBeDefined();
  });

  it('CreateSubCircuitDialog の送信で指定した入出力ポート数でサブ回路が追加される', () => {
    const store = createStore();
    renderContainer(store);

    fireEvent.click(screen.getByText('+ 追加'));
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'MySub' },
    });
    fireEvent.change(screen.getByLabelText('入力ポート数:'), {
      target: { value: '3' },
    });
    fireEvent.change(screen.getByLabelText('出力ポート数:'), {
      target: { value: '2' },
    });

    fireEvent.click(screen.getByText('追加'));

    const sub = store.get(projectAtom).defs?.MySub;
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
        wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
      };
      store.set(projectAtom, project);
      renderContainer(store);

      clickCell(1, 0);

      expect(
        screen.getByText('ボタンのセルにはワイヤを入力できません')
      ).toBeDefined();
      expect(store.get(projectAtom)).toBe(project);
    });

    // バグ修正: マスからマスへドラッグして離すと click が SVG に届き、ダミー座標 (0, 0) に置こうとしていた
    it('マスからマスへドラッグして離しても（click が SVG の背景に届いても）、(0, 0) に置かない', () => {
      const store = withMode(createStore(), 'place-part');
      const project: CircuitJson = {
        wires: [{ s: [1, 0], d: [0, 0], k: 'p' }],
      };
      store.set(projectAtom, project);
      renderContainer(store);

      const svg = document.querySelector('[data-cell="1,0"]')!.closest('svg')!;
      fireEvent.click(svg);

      expect(screen.queryByRole('alert')).toBeNull();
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

    it('コンテキストメニューの Delete で、選択したセルのコンポーネントが消える（ワイヤのないパーツも）', () => {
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
        { type: 'push_btn', target: [4, 4] },
      ]);
    });

    it('読み込んだ generator のセルを選んで Delete で、generator とセルが消える（UI パーツしか消さなかったバグの再現）', () => {
      const store = createStore();
      store.set(projectAtom, {
        wires: [],
        components: [
          { type: 'generator', target: [2, 2], pattern: '01' },
          { type: 'push_btn', target: [4, 4] },
        ],
      });
      renderContainer(store);
      act(() => {
        store.set(viewSelectedCellsAtom, [{ x: 2, y: 2 }]);
      });

      const grid = document
        .querySelector('[data-cell="2,2"]')!
        .closest('[tabindex="0"]')!;
      fireEvent.keyDown(grid, { key: 'Delete', code: 'Delete' });

      expect(store.get(projectAtom).components).toEqual([
        { type: 'push_btn', target: [4, 4] },
      ]);
      // セルも消える: 全選択（存在するセルだけを選ぶ）に (2, 2) が入らない
      fireEvent.keyDown(grid, { key: 'a', code: 'KeyA', ctrlKey: true });
      expect(store.get(viewSelectedCellsAtom)).toEqual([{ x: 4, y: 4 }]);
    });
  });

  describe('目印（UI パーツ以外のコンポーネント）', () => {
    it('定義の編集タブに rand_in / clock / cell_color3_light が描かれる', () => {
      const project: CircuitJson = {
        wires: [],
        defs: {
          Sub1: {
            wires: [],
            in: [[0, 0]],
            out: [[5, 0]],
            components: [
              { type: 'rand_in', target: [1, 0] },
              { type: 'clock', target: [2, 0], interval: '1' },
              { type: 'cell_color3_light', target: [3, 1] },
            ],
          },
        },
      };
      renderContainer(setupSubCircuitStore(project, 'Sub1'));

      expect(
        [...document.querySelectorAll('[data-component]')].map((el) => [
          el.getAttribute('data-component'),
          el.getAttribute('data-component-pos'),
        ])
      ).toEqual([
        ['rand_in', '1,0'],
        ['clock', '2,0'],
        ['cell_color3_light', '3,1'],
      ]);
      // 定義の編集タブには値がない
      expect(
        document
          .querySelector('[data-component="cell_color3_light"]')!
          .getAttribute('data-color3')
      ).toBe('none');
      // 説明は当たり判定のマス（ホバーされる要素）の <title> に出る
      expect(
        document.querySelector('[data-cell="2,0"] title')?.textContent
      ).toBe('Clock (2, 0): 1 s');
      expect(
        document.querySelector('[data-cell="4,2"] title')?.textContent
      ).toBe('Color light (3, 1)');
    });
  });

  describe('定義の管理', () => {
    const project: CircuitJson = {
      wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
      modules: [{ name: 'inv0', def: 'inv', in: [[1, 0]], out: [[2, 0]] }],
      defs: {
        inv: { wires: [], in: [[0, 0]], out: [[3, 0]] },
        unused: { wires: [], in: [[0, 0]], out: [[3, 0]] },
      },
    };

    it('サイドバーに定義のポート数と使用数を出す', () => {
      const store = createStore();
      store.set(projectAtom, project);
      renderContainer(store);
      const sidebar = screen.getByRole('navigation', { name: '回路一覧' });
      expect(sidebar).toHaveTextContent('inv1→1 ×1');
      expect(sidebar).toHaveTextContent('unused1→1');
    });

    it('使われていない定義はすぐに削除する', () => {
      const store = createStore();
      store.set(projectAtom, project);
      renderContainer(store);
      fireEvent.click(screen.getByRole('button', { name: 'unused を削除' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(Object.keys(store.get(projectAtom).defs!)).toEqual(['inv']);
    });

    it('使われている定義の削除でダイアログが開き、確定するとモジュールも消える（ワイヤは残る）', () => {
      const store = createStore();
      store.set(projectAtom, project);
      renderContainer(store);

      fireEvent.click(screen.getByRole('button', { name: 'inv を削除' }));
      expect(screen.getByRole('dialog')).toHaveTextContent('Main（1 個）');
      fireEvent.click(
        screen.getByRole('button', { name: 'モジュールごと削除' })
      );

      const result = store.get(projectAtom);
      expect(Object.keys(result.defs!)).toEqual(['unused']);
      expect(result.modules).toEqual([]);
      expect(result.wires).toEqual(project.wires);
    });

    it('Inspector で定義を改名すると、参照とタブが追従する', () => {
      const store = setupSubCircuitStore(project, 'inv');
      renderContainer(store);

      fireEvent.click(screen.getByRole('button', { name: '名前を変更' }));
      fireEvent.change(screen.getByLabelText('新しい名前:'), {
        target: { value: 'not' },
      });
      fireEvent.click(screen.getByRole('button', { name: '変更' }));

      const result = store.get(projectAtom);
      expect(Object.keys(result.defs!)).toEqual(['not', 'unused']);
      expect(result.modules![0].def).toBe('not');
      expect(asCircuitPanel(store.get(panelsAtom)[1]).circuitRef).toEqual({
        main: false,
        id: 'not',
      });
    });

    it('ポート数の追加を拒否した理由は、プロジェクトが変わったら消える', () => {
      const store = setupSubCircuitStore(
        {
          ...project,
          defs: {
            ...project.defs,
            inv: {
              wires: [{ s: [0, 1], d: [1, 1], k: 'p' }],
              in: [[0, 0]],
              out: [[3, 0]],
            },
          },
        },
        'inv'
      );
      renderContainer(store);
      const portInput = screen.getByLabelText('入力ポート');
      fireEvent.change(portInput, { target: { value: '2' } });
      fireEvent.blur(portInput);
      const reason =
        '追加先 (0, 1) にセルがあります。ポート列を移動してから追加してください';
      expect(screen.getByText(reason)).toBeInTheDocument();

      act(() => {
        store.set(projectAtom, { ...store.get(projectAtom), wires: [] });
      });
      expect(screen.queryByText(reason)).toBeNull();
    });

    it('Inspector でポート数を変えると、使っているモジュールにも反映される', () => {
      const store = setupSubCircuitStore(project, 'inv');
      renderContainer(store);

      expect(
        screen.getByText('使用中の 1 個のモジュールにも反映されます')
      ).toBeInTheDocument();
      // ポート数は blur / Enter で確定する（入力の途中の値でポートを減らさない）
      const portInput = screen.getByLabelText('入力ポート');
      fireEvent.change(portInput, { target: { value: '2' } });
      expect(store.get(projectAtom).defs!.inv.in).toHaveLength(1);
      fireEvent.blur(portInput);

      const result = store.get(projectAtom);
      expect(result.defs!.inv.in).toEqual([
        [0, 0],
        [0, 1],
      ]);
      expect(result.modules![0].in).toEqual([
        [1, 0],
        [1, 1],
      ]);
    });
  });

  describe('問題の表示', () => {
    const problems: CircuitProblem[] = [
      {
        circuit: { main: false, id: 'Sub1' },
        code: 'sub-cell-outside-band',
        message: 'セルが入力ポート列と出力ポート列の間（帯）にありません',
        pos: { x: 5, y: 1 },
      },
    ];
    const project: CircuitJson = {
      wires: [],
      defs: {
        Sub1: {
          wires: [{ s: [1, 1], d: [5, 1], k: 'p' }],
          in: [[0, 0]],
          out: [[3, 0]],
        },
      },
    };

    it('問題の枠のあるセルでも、クリックがセルの操作に届く（枠がポインタを奪っていたバグの再現）', () => {
      const store = setupSubCircuitStore(project, 'Sub1');
      store.set(problemsAtom, problems);
      renderContainer(store, new CircuitValidatorStub(problems));
      expect(
        document.querySelector('[data-problem-pos="5,1"]')
      ).toHaveAttribute('pointer-events', 'none');
    });

    it('問題パネルの行のクリックで、その回路のタブを開く。グリッドに問題の印とサイドバーの ⚠ が出る', () => {
      const store = createStore();
      store.set(projectAtom, project);
      store.set(problemsAtom, problems);
      renderContainer(store, new CircuitValidatorStub(problems));

      expect(
        screen.getAllByRole('img', { name: '問題があります' })
      ).toHaveLength(1);
      fireEvent.click(screen.getByRole('button', { name: /問題 \(1\)/ }));
      fireEvent.click(screen.getByRole('button', { name: /Sub1\s*\(5, 1\)/ }));

      const panels = store.get(panelsAtom);
      const active = panels.find((p) => p.id === store.get(activePanelIdAtom));
      expect(asCircuitPanel(active).circuitRef).toEqual({
        main: false,
        id: 'Sub1',
      });
      expect(document.querySelector('[data-problem-pos="5,1"]')).not.toBeNull();
      // 定義のタブでは帯の外を網掛けする
      expect(document.querySelector('[data-band-outside]')).not.toBeNull();
    });
  });

  describe('モジュールの配置（プレビュー・名前）', () => {
    // 既存の inverter0: 入力 (1,0)、出力 (2,0)。(9,0) → (5,1) のワイヤがある
    const project: CircuitJson = {
      wires: [{ s: [9, 0], d: [5, 1], k: 'p' }],
      modules: [
        { name: 'inverter0', def: 'inverter', in: [[1, 0]], out: [[2, 0]] },
      ],
      defs: { inverter: { wires: [], in: [[0, 0]], out: [[3, 0]] } },
    };

    function setupPlace() {
      const store = withMode(createStore(), 'place-sub');
      store.set(projectAtom, project);
      store.set(placementTargetAtom, 'inverter');
      renderContainer(store);
      return store;
    }

    function hover(gx: number, gy: number): void {
      fireEvent.mouseMove(document.querySelector(`[data-cell="${gx},${gy}"]`)!);
    }

    it('ホバーした位置に、置けるかどうかのゴーストを出す', () => {
      setupPlace();
      hover(6, 3);
      expect(document.querySelector('[data-ghost-state]')).toHaveAttribute(
        'data-ghost-state',
        'valid'
      );
    });

    it('置けない位置（出力ポートにワイヤが入るセル）では invalid になり、クリックしても追加されない', () => {
      const store = setupPlace();
      hover(4, 1);
      expect(document.querySelector('[data-ghost-state]')).toHaveAttribute(
        'data-ghost-state',
        'invalid'
      );
      clickCell(4, 1);
      expect(store.get(projectAtom).modules).toHaveLength(1);
      // 置けない理由は、ゴーストの下とエラー通知の両方に出る
      expect(
        screen.getAllByText('出力ポート 0 (5, 1) にワイヤが入っています')
      ).toHaveLength(2);
    });

    it('連鎖（既存モジュールの出力を入力にする位置）に置け、名前が自動で付く', () => {
      const store = setupPlace();
      clickCell(2, 0);
      expect(store.get(projectAtom).modules![1]).toEqual({
        name: 'inverter1',
        def: 'inverter',
        in: [[2, 0]],
        out: [[3, 0]],
      });
    });

    it('置いた後も Place モードのままで、Escape で View モードに戻る', () => {
      const store = setupPlace();
      clickCell(6, 3);
      expect(store.get(editorModeAtom)).toBe('place-sub');
      const grid = document
        .querySelector('[data-cell="6,3"]')!
        .closest('[tabindex="0"]')!;
      fireEvent.keyDown(grid, { key: 'Escape' });
      expect(store.get(editorModeAtom)).toBe('view');
    });

    it('SVG の外に出るとゴーストを消す', () => {
      setupPlace();
      hover(6, 3);
      fireEvent.mouseLeave(document.querySelector('svg')!);
      expect(document.querySelector('[data-ghost-state]')).toBeNull();
    });
  });

  describe('モジュールの操作', () => {
    // inv0（入力 (1,0)、出力 (2,0)）と inv1（入力 (5,0)、出力 (6,0)）。(0,0)→(1,0) のワイヤ
    const project: CircuitJson = {
      wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
      modules: [
        { name: 'inv0', def: 'inverter', in: [[1, 0]], out: [[2, 0]] },
        { name: 'inv1', def: 'inverter', in: [[5, 0]], out: [[6, 0]] },
      ],
      defs: { inverter: { wires: [], in: [[0, 0]], out: [[3, 0]] } },
    };

    function setupView(mode: EditorMode = 'view') {
      const store = withMode(createStore(), mode);
      store.set(projectAtom, project);
      renderContainer(store);
      return store;
    }

    function pressModule(index: number): void {
      const hit = document.querySelector(
        `[data-module-index="${index}"] [data-module-hit]`
      );
      expect(hit).not.toBeNull();
      fireEvent.mouseDown(hit!, { button: 0 });
      fireEvent.mouseUp(hit!, { button: 0 });
    }

    function grid(): Element {
      return document
        .querySelector('[data-cell="0,0"]')!
        .closest('[tabindex="0"]')!;
    }

    it('枠線のクリックで選択し、Inspector にモジュールを出す', () => {
      setupView();
      pressModule(1);
      const inspector = screen.getByRole('complementary', {
        name: 'Inspector',
      });
      expect(inspector).toHaveTextContent('モジュール');
      expect(screen.getByLabelText('インスタンス名')).toHaveValue('inv1');
      expect(document.querySelector('[data-module-index="1"]')).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    });

    it('Delete キーで選択中のモジュールを消す（ワイヤは残す）', () => {
      const store = setupView();
      pressModule(0);
      fireEvent.keyDown(grid(), { key: 'Delete' });
      const result = store.get(projectAtom);
      expect(result.modules!.map((m) => m.name)).toEqual(['inv1']);
      expect(result.wires).toEqual(project.wires);
    });

    it('Delete モードの枠線のクリックでは消さない（選択だけ）', () => {
      const store = setupView('delete');
      pressModule(0);
      expect(store.get(projectAtom).modules).toHaveLength(2);
      expect(screen.getByLabelText('インスタンス名')).toHaveValue('inv0');
    });

    it('前方のモジュールを消した後は、選択が解除される（別のモジュールを指さない）', () => {
      const store = setupView();
      pressModule(1);
      act(() => {
        store.set(projectAtom, {
          ...project,
          modules: [project.modules![1]],
        });
      });
      expect(screen.queryByLabelText('インスタンス名')).toBeNull();
    });

    it('矢印キーで 1 セル動かし、共有していないポートのワイヤが追従する', () => {
      const store = setupView();
      pressModule(0);
      fireEvent.keyDown(grid(), { key: 'ArrowDown' });
      const result = store.get(projectAtom);
      expect(result.modules![0]).toMatchObject({ in: [[1, 1]], out: [[2, 1]] });
      expect(result.wires).toEqual([{ s: [0, 0], d: [1, 1], k: 'p' }]);
      // 選択は動かしたモジュールのまま
      expect(screen.getByLabelText('インスタンス名')).toHaveValue('inv0');
    });

    it('インスタンス名の重複はエラーを出し、名前を変えない', () => {
      const store = setupView();
      pressModule(0);
      const input = screen.getByLabelText('インスタンス名');
      fireEvent.change(input, { target: { value: 'inv1' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(
        screen.getByText('同じ名前のモジュールがあります')
      ).toBeInTheDocument();
      expect(store.get(projectAtom).modules![0].name).toBe('inv0');
    });

    it('Inspector の幅でモジュールの形を変える', () => {
      const store = setupView();
      pressModule(1);
      const widthInput = screen.getByLabelText('幅');
      fireEvent.change(widthInput, { target: { value: '3' } });
      fireEvent.blur(widthInput);
      expect(store.get(projectAtom).modules![1]).toMatchObject({
        in: [[5, 0]],
        out: [[8, 0]],
      });
    });

    it('名前の下書き中に別のモジュールを押しても、別のモジュールの名前は変わらない（blur の確定先を取り違えたバグの再現）', () => {
      const store = setupView();
      pressModule(0);
      const input = screen.getByLabelText('インスタンス名');
      act(() => input.focus());
      fireEvent.change(input, { target: { value: 'renamed' } });
      // 枠線の mousedown で選択が inv1 に切り替わり、続くコンテナのフォーカスで欄の blur が起きる
      pressModule(1);
      expect(store.get(projectAtom).modules!.map((m) => m.name)).toEqual([
        'renamed',
        'inv1',
      ]);
    });

    it('モジュールのメニューの「名前を変更」で、Inspector のインスタンス名の欄にフォーカスする', () => {
      setupView();
      fireEvent.contextMenu(
        document.querySelector('[data-module-index="0"] [data-module-hit]')!
      );
      fireEvent.click(screen.getByRole('menuitem', { name: '名前を変更' }));
      expect(screen.getByLabelText('インスタンス名')).toHaveFocus();
    });

    it('箱の内側のセルのクリックはセルの操作になる', () => {
      const store = withMode(createStore(), 'positive');
      store.set(projectAtom, {
        ...project,
        modules: [{ name: 'w', def: 'inverter', in: [[1, 0]], out: [[4, 0]] }],
      });
      renderContainer(store);
      clickCell(2, 0);
      clickCell(3, 0);
      expect(store.get(projectAtom).wires).toContainEqual({
        s: [2, 0],
        d: [3, 0],
        k: 'p',
      });
    });

    it('右クリックでモジュール用のメニューを出し、「削除」で消す', () => {
      const store = setupView();
      const hit = document.querySelector(
        '[data-module-index="0"] [data-module-hit]'
      )!;
      fireEvent.contextMenu(hit);
      expect(
        screen.getByRole('menu', { name: 'モジュール操作' })
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole('menuitem', { name: '削除' }));
      expect(store.get(projectAtom).modules!.map((m) => m.name)).toEqual([
        'inv1',
      ]);
    });
  });

  describe('シミュレーションとインスタンスタブ', () => {
    const project: CircuitJson = {
      wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
      modules: [{ name: 'inv0', def: 'inverter', in: [[1, 0]], out: [[2, 0]] }],
      defs: {
        inverter: {
          wires: [{ s: [0, 0], d: [3, 0], k: 'n' }],
          in: [[0, 0]],
          out: [[3, 0]],
        },
      },
    };

    function openInstanceOfInv0(): void {
      fireEvent.mouseDown(
        document.querySelector('[data-module-index="0"] [data-module-hit]')!,
        { button: 0 }
      );
      fireEvent.click(
        screen.getByRole('button', { name: 'インスタンスを開く' })
      );
    }

    it('Main に問題があると Play を無効にし、「Main に問題があります」で問題パネルを開く', () => {
      const problems: CircuitProblem[] = [
        {
          circuit: { main: true },
          code: 'self-loop',
          message: '自分自身へのワイヤがあります',
          pos: { x: 0, y: 0 },
        },
      ];
      const store = createStore();
      store.set(problemsAtom, problems);
      renderContainer(store, new CircuitValidatorStub(problems));

      expect(screen.getByRole('button', { name: 'play' })).toBeDisabled();
      fireEvent.click(
        screen.getByRole('button', { name: '⚠ Main に問題があります' })
      );
      expect(
        screen.getByRole('button', { name: /問題 \(1\)/ })
      ).toHaveAttribute('aria-expanded', 'true');
    });

    it('一時停止中に Main に問題ができても、再開は止めない', () => {
      const store = createStore();
      store.set(projectAtom, project);
      renderContainer(
        store,
        new CircuitValidatorStub(),
        new SimulatorFactoryStub()
      );
      fireEvent.click(screen.getByRole('button', { name: 'play' }));
      fireEvent.click(screen.getByRole('button', { name: 'pause' }));
      act(() => {
        store.set(problemsAtom, [
          {
            circuit: { main: true },
            code: 'self-loop',
            message: '自分自身へのワイヤがあります',
            pos: null,
          },
        ]);
      });
      expect(screen.getByRole('button', { name: 'play' })).toBeEnabled();
    });

    it('シミュレータを作れなければ開始せず、理由を出す', () => {
      const store = createStore();
      renderContainer(
        store,
        new CircuitValidatorStub(),
        failingSimulatorFactory({
          code: 'self-loop',
          message: 'core message',
          subCircuitPath: [],
          pos: null,
        })
      );
      fireEvent.click(screen.getByRole('button', { name: 'play' }));
      expect(screen.getByRole('alert')).toHaveTextContent(
        '自分自身へのワイヤがあります'
      );
      expect(screen.getByRole('button', { name: 'play' })).toBeEnabled();
    });

    it('Inspector の「インスタンスを開く」でインスタンスタブとパンくずを出し、編集モードを無効にする', () => {
      const store = createStore();
      store.set(projectAtom, project);
      renderContainer(store);

      openInstanceOfInv0();

      const active = store
        .get(panelsAtom)
        .find((p) => p.id === store.get(activePanelIdAtom))!;
      expect(asCircuitPanel(active).instancePath).toEqual(['inv0']);
      const breadcrumb = screen.getByRole('navigation', {
        name: 'インスタンスの階層',
      });
      expect(breadcrumb).toHaveTextContent('Main›inv0: inverter');
      expect(screen.getByRole('button', { name: 'Positive' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Positive' })).toHaveAttribute(
        'title',
        'インスタンスは読み取り専用です'
      );
      expect(
        screen.getByRole('complementary', { name: 'Inspector' })
      ).toHaveTextContent('インスタンス');
      // パンくずの Main で Main の編集タブに戻る
      fireEvent.click(within(breadcrumb).getByRole('button', { name: 'Main' }));
      const back = store
        .get(panelsAtom)
        .find((p) => p.id === store.get(activePanelIdAtom))!;
      expect(asCircuitPanel(back).circuitRef).toEqual({ main: true });
      expect(asCircuitPanel(back).instancePath ?? null).toBeNull();
    });

    it('実行中にインスタンスタブを閉じてもリセットしない', () => {
      const store = createStore();
      store.set(projectAtom, project);
      renderContainer(
        store,
        new CircuitValidatorStub(),
        new SimulatorFactoryStub()
      );
      fireEvent.click(screen.getByRole('button', { name: 'play' }));
      openInstanceOfInv0();

      fireEvent.click(screen.getByRole('button', { name: 'inv0 を閉じる' }));

      expect(screen.getByRole('button', { name: 'pause' })).toBeEnabled();
    });

    it('開始後に追加したモジュールのインスタンスタブでは「stop して開始し直すと表示します」を出す', () => {
      const store = createStore();
      store.set(projectAtom, project);
      // シミュレータは inv0 を知らない（getInstanceCell が unknown-instance を投げる）
      renderContainer(
        store,
        new CircuitValidatorStub(),
        new SimulatorFactoryStub()
      );
      fireEvent.click(screen.getByRole('button', { name: 'play' }));

      openInstanceOfInv0();

      expect(screen.getByRole('status')).toHaveTextContent(
        '開始後に追加・改名されたインスタンスです。stop して開始し直すと表示します'
      );
    });
  });

  describe('浮かせた貼り付け', () => {
    // (1,1)→(2,1) をコピーする元。(5,1)→(6,1) は重なりの確認用
    const project: CircuitJson = {
      wires: [
        { s: [1, 1], d: [2, 1], k: 'p' },
        { s: [5, 1], d: [6, 1], k: 'n' },
      ],
    };

    function cellEl(x: number, y: number): Element {
      const el = document.querySelector(`[data-cell="${x},${y}"]`);
      expect(el).not.toBeNull();
      return el!;
    }

    function grid(): Element {
      return cellEl(0, 0).closest('[tabindex="0"]')!;
    }

    function menuItem(name: string): HTMLElement {
      return screen.getByRole('menuitem', { name });
    }

    /** 浮いたセルの座標（"x,y"） */
    function ghostCells(): string[] {
      return [...document.querySelectorAll('[data-paste-cell]')].map(
        (el) => el.getAttribute('data-paste-cell')!
      );
    }

    /** (1,1)→(2,1) を選んでコピーした状態にする */
    function setupCopied(store = createStore()) {
      store.set(projectAtom, project);
      renderContainer(store);
      // マウント時のモード変更の effect が選択をクリアするので、描画の後で選択する
      act(() => {
        store.set(viewSelectedCellsAtom, [
          { x: 1, y: 1 },
          { x: 2, y: 1 },
        ]);
      });
      fireEvent.contextMenu(cellEl(1, 1));
      fireEvent.click(menuItem('Copy'));
      return store;
    }

    function pasteAt(x: number, y: number): void {
      fireEvent.contextMenu(cellEl(x, y));
      fireEvent.click(menuItem('Paste'));
    }

    it('右クリックしたセルを左上として浮かせ、回路はまだ変えない（常に (0, 0) に貼っていたバグの再現）', () => {
      const store = setupCopied();
      pasteAt(3, 3);
      expect(ghostCells()).toEqual(['3,3', '4,3']);
      expect(store.get(projectAtom).wires).toEqual(project.wires);
      // キーがすぐ効くよう、グリッドにフォーカスを移す
      expect(document.activeElement).toBe(grid());
    });

    it('枠をドラッグすると、ポインタの移動量の分だけ動く', () => {
      setupCopied();
      pasteAt(3, 3);
      const area = document.querySelector('[data-paste-area]')!;
      fireEvent.mouseDown(area, { button: 0, clientX: 100, clientY: 100 });
      // セルの大きさ（既定 60）の 2 つ分右、1 つ分下
      fireEvent.mouseMove(area, { clientX: 220, clientY: 160 });
      expect(ghostCells()).toEqual(['5,4', '6,4']);
      fireEvent.mouseUp(area, { clientX: 220, clientY: 160 });
      expect(ghostCells()).toEqual(['5,4', '6,4']);
    });

    it('矢印キーで 1 セル動かし、Enter で確定する。貼ったセルが選択される', () => {
      const store = setupCopied();
      pasteAt(3, 3);
      fireEvent.keyDown(grid(), { key: 'ArrowDown' });
      fireEvent.keyDown(grid(), { key: 'Enter' });
      expect(store.get(projectAtom).wires).toEqual([
        ...project.wires,
        { s: [3, 4], d: [4, 4], k: 'p' },
      ]);
      expect(store.get(viewSelectedCellsAtom)).toEqual([
        { x: 3, y: 4 },
        { x: 4, y: 4 },
      ]);
      expect(ghostCells()).toEqual([]);
    });

    it('重なる位置では Enter で確定せず、浮かせたまま理由を出す', () => {
      const store = setupCopied();
      pasteAt(5, 1);
      expect(document.querySelector('[data-paste-ghost]')).toHaveAttribute(
        'data-paste-ghost',
        'invalid'
      );
      expect(screen.getByText('(5, 1) には既にセルがあります')).toBeDefined();
      fireEvent.keyDown(grid(), { key: 'Enter' });
      expect(store.get(projectAtom).wires).toEqual(project.wires);
      expect(ghostCells()).toEqual(['5,1', '6,1']);
    });

    it('枠の外の左クリックで確定する。重なっていれば ErrorPopup にも理由を出す', () => {
      const store = setupCopied();
      pasteAt(5, 1);
      fireEvent.mouseDown(cellEl(10, 5), { button: 0 });
      expect(store.get(projectAtom).wires).toEqual(project.wires);
      // ゴーストの理由と ErrorPopup の 2 か所
      expect(screen.getAllByText('(5, 1) には既にセルがあります')).toHaveLength(
        2
      );

      fireEvent.keyDown(grid(), { key: 'ArrowDown' });
      fireEvent.mouseDown(cellEl(10, 5), { button: 0 });
      expect(store.get(projectAtom).wires).toHaveLength(3);
      expect(ghostCells()).toEqual([]);
    });

    it('Escape で取り消す。クリップボードは残り、もう一度貼れる', () => {
      const store = setupCopied();
      pasteAt(3, 3);
      fireEvent.keyDown(grid(), { key: 'Escape' });
      expect(ghostCells()).toEqual([]);
      expect(store.get(projectAtom).wires).toEqual(project.wires);
      expect(store.get(clipboardAtom)).not.toBeNull();
      pasteAt(8, 3);
      expect(ghostCells()).toEqual(['8,3', '9,3']);
    });

    it.each([
      ['右クリック', { button: 2 }],
      ['macOS の Ctrl+クリック', { button: 0, ctrlKey: true }],
    ])('%s で取り消し、セルのメニューは開かない', (_, init) => {
      setupCopied();
      pasteAt(3, 3);
      fireEvent.mouseDown(cellEl(10, 5), init);
      fireEvent.contextMenu(cellEl(10, 5));
      expect(ghostCells()).toEqual([]);
      expect(screen.queryByRole('menu')).toBeNull();
    });

    it('Delete で取り消す', () => {
      setupCopied();
      pasteAt(3, 3);
      fireEvent.keyDown(grid(), { key: 'Delete' });
      expect(ghostCells()).toEqual([]);
    });

    it('SVG の外で離したら、ドラッグだけを取り消して元の位置に残す', () => {
      setupCopied();
      pasteAt(3, 3);
      const area = document.querySelector('[data-paste-area]')!;
      fireEvent.mouseDown(area, { button: 0, clientX: 100, clientY: 100 });
      fireEvent.mouseMove(area, { clientX: 220, clientY: 100 });
      fireEvent.mouseUp(window, { clientX: 220, clientY: 100 });
      expect(ghostCells()).toEqual(['3,3', '4,3']);
    });

    it('枠のドラッグ中の Enter は扱わない（見えている位置と違う位置に書き込まない）', () => {
      const store = setupCopied();
      pasteAt(3, 3);
      const area = document.querySelector('[data-paste-area]')!;
      fireEvent.mouseDown(area, { button: 0, clientX: 100, clientY: 100 });
      fireEvent.mouseMove(area, { clientX: 220, clientY: 100 });
      fireEvent.keyDown(grid(), { key: 'Enter' });
      expect(store.get(projectAtom).wires).toEqual(project.wires);
      fireEvent.mouseUp(area, { clientX: 220, clientY: 100 });
      fireEvent.keyDown(grid(), { key: 'Enter' });
      expect(store.get(projectAtom).wires).toContainEqual({
        s: [5, 3],
        d: [6, 3],
        k: 'p',
      });
    });

    it('左クリックで確定した後の右クリックでは、セルのメニューが開く', () => {
      setupCopied();
      pasteAt(3, 3);
      fireEvent.mouseDown(cellEl(10, 5), { button: 0 });
      expect(ghostCells()).toEqual([]);
      fireEvent.contextMenu(cellEl(10, 5));
      expect(screen.getByRole('menu')).toBeDefined();
    });

    it('浮かせている間にタブを切り替えると取り消す', () => {
      const store = createStore();
      const other: PanelState = {
        ...createDefaultPanel(() => 'other-panel-id'),
        circuitRef: { main: false, id: 'sub' },
      };
      const main = createDefaultPanel(() => 'main-panel-id');
      store.set(panelsAtom, [main, other]);
      store.set(activePanelIdAtom, main.id);
      store.set(projectAtom, {
        ...project,
        defs: { sub: { wires: [], in: [[0, 0]], out: [[5, 0]] } },
      });
      setupCopied(store);
      pasteAt(3, 3);
      expect(store.get(pasteSessionAtom)).not.toBeNull();
      act(() => {
        store.set(activePanelIdAtom, other.id);
      });
      expect(store.get(pasteSessionAtom)).toBeNull();
    });

    it('浮かせている間にモジュールの枠を右クリックしても、モジュールのメニューは開かない（取り消した後にメニューが開いていたバグの再現）', () => {
      const store = createStore();
      store.set(projectAtom, {
        ...project,
        modules: [{ name: 'inv0', def: 'inv', in: [[10, 3]], out: [[12, 3]] }],
        defs: { inv: { wires: [], in: [[0, 0]], out: [[2, 0]] } },
      });
      renderContainer(store);
      act(() => {
        store.set(viewSelectedCellsAtom, [
          { x: 1, y: 1 },
          { x: 2, y: 1 },
        ]);
      });
      fireEvent.contextMenu(cellEl(1, 1));
      fireEvent.click(menuItem('Copy'));
      pasteAt(3, 3);
      // 浮かせている間はモジュールの当たり判定がないので、mousedown は下のセルに届く。
      // 取り消しで当たり判定が戻り、続く contextmenu はモジュールの枠に届く（ブラウザでの順序）
      expect(
        document.querySelector('[data-module-index="0"] [data-module-hit]')
      ).toBeNull();
      fireEvent.mouseDown(cellEl(10, 3), { button: 2 });
      const hit = document.querySelector(
        '[data-module-index="0"] [data-module-hit]'
      );
      expect(hit).not.toBeNull();
      fireEvent.contextMenu(hit!);
      expect(ghostCells()).toEqual([]);
      expect(screen.queryByRole('menu')).toBeNull();
    });

    it('浮かせている間に Toolbar で Positive にすると取り消す', () => {
      const store = setupCopied();
      pasteAt(3, 3);
      fireEvent.click(screen.getByRole('button', { name: 'Positive' }));
      expect(ghostCells()).toEqual([]);
      expect(store.get(pasteSessionAtom)).toBeNull();
    });

    it('定義のタブで、帯の外に出る位置には置けない', () => {
      // 入力列 (0,0)、出力列 (5,0) の定義。(2,0)→(3,0) をコピーして (6,2) に貼る
      const store = setupSubCircuitStore(
        {
          wires: [],
          defs: {
            sub: {
              wires: [{ s: [2, 0], d: [3, 0], k: 'p' }],
              in: [[0, 0]],
              out: [[5, 0]],
            },
          },
        },
        'sub'
      );
      renderContainer(store);
      act(() => {
        store.set(viewSelectedCellsAtom, [
          { x: 2, y: 0 },
          { x: 3, y: 0 },
        ]);
      });
      fireEvent.contextMenu(cellEl(2, 0));
      fireEvent.click(menuItem('Copy'));
      pasteAt(6, 2);
      fireEvent.keyDown(grid(), { key: 'Enter' });
      expect(screen.getByText('(6, 2) が帯の外です')).toBeDefined();
      expect(store.get(projectAtom).defs!.sub.wires).toHaveLength(1);
    });

    it('コピーできるワイヤがない選択では Copy が無効', () => {
      const store = createStore();
      store.set(projectAtom, project);
      renderContainer(store);
      act(() => {
        store.set(viewSelectedCellsAtom, [{ x: 2, y: 1 }]);
      });
      fireEvent.contextMenu(cellEl(2, 1));
      expect(menuItem('Copy')).toBeDisabled();
      expect(menuItem('Copy')).toHaveAttribute(
        'title',
        '選択の中にワイヤがありません'
      );
    });

    it('シミュレーション中は貼り付けを始めない（Paste を無効にする）。コピーはできる', () => {
      const store = createStore();
      store.set(projectAtom, {
        wires: [{ s: [1, 1], d: [2, 1], k: 'p' }],
        components: [{ type: 'toggle_btn', target: [8, 8] }],
      });
      const factory = new SimulatorFactoryStub();
      renderContainer(store, new CircuitValidatorStub(), factory);
      fireEvent.click(screen.getByRole('button', { name: 'play' }));
      act(() => {
        store.set(viewSelectedCellsAtom, [
          { x: 1, y: 1 },
          { x: 2, y: 1 },
        ]);
      });
      fireEvent.contextMenu(cellEl(1, 1));
      fireEvent.click(menuItem('Copy'));
      expect(store.get(clipboardAtom)).not.toBeNull();

      fireEvent.contextMenu(cellEl(3, 3));
      expect(menuItem('Paste')).toBeDisabled();
      expect(store.get(pasteSessionAtom)).toBeNull();
    });
  });

  describe('キー操作', () => {
    // (1,1)→(2,1)、(5,1)→(6,1)
    const project: CircuitJson = {
      wires: [
        { s: [1, 1], d: [2, 1], k: 'p' },
        { s: [5, 1], d: [6, 1], k: 'n' },
      ],
    };

    function cellEl(x: number, y: number): Element {
      const el = document.querySelector(`[data-cell="${x},${y}"]`);
      expect(el).not.toBeNull();
      return el!;
    }

    function grid(): Element {
      return cellEl(0, 0).closest('[tabindex="0"]')!;
    }

    function ghostCells(): string[] {
      return [...document.querySelectorAll('[data-paste-cell]')].map(
        (el) => el.getAttribute('data-paste-cell')!
      );
    }

    function setup(mode: EditorMode = 'view') {
      const store = withMode(createStore(), mode);
      store.set(projectAtom, project);
      renderContainer(store);
      return store;
    }

    function selectFirstWire(store: ReturnType<typeof createStore>): void {
      act(() => {
        store.set(viewSelectedCellsAtom, [
          { x: 1, y: 1 },
          { x: 2, y: 1 },
        ]);
      });
    }

    const ctrl = (code: string) => ({
      key: code.slice(-1).toLowerCase(),
      code,
      ctrlKey: true,
    });

    it('Ctrl+C → ポインタの位置で Ctrl+V で浮かせ、Enter で確定するとセルが複製される', () => {
      const store = setup();
      selectFirstWire(store);
      fireEvent.keyDown(grid(), ctrl('KeyC'));
      fireEvent.mouseMove(cellEl(3, 3));
      fireEvent.keyDown(grid(), ctrl('KeyV'));
      expect(ghostCells()).toEqual(['3,3', '4,3']);
      expect(store.get(projectAtom).wires).toEqual(project.wires);
      fireEvent.keyDown(grid(), { key: 'Enter', code: 'Enter' });
      expect(store.get(projectAtom).wires).toContainEqual({
        s: [3, 3],
        d: [4, 3],
        k: 'p',
      });
    });

    it('ポインタがグリッドの外なら、表示範囲の中央にクリップボードの中央を合わせて浮かせる', () => {
      const store = withMode(createStore(), 'view');
      // 幅 4 セル（(1,1)→(4,1)）。中央寄せで左に floor(3 / 2) = 1 ずれる
      store.set(projectAtom, {
        wires: [{ s: [1, 1], d: [4, 1], k: 'p' }],
      });
      renderContainer(store);
      act(() => {
        store.set(viewSelectedCellsAtom, [
          { x: 1, y: 1 },
          { x: 4, y: 1 },
        ]);
      });
      fireEvent.keyDown(grid(), ctrl('KeyC'));
      fireEvent.mouseMove(cellEl(3, 3));
      fireEvent.mouseLeave(cellEl(3, 3).closest('svg')!);
      fireEvent.keyDown(grid(), ctrl('KeyV'));
      // jsdom では表示範囲の大きさが 0 なので、中央は offset (0, 0) のセル
      expect(ghostCells()).toEqual(['-1,0', '2,0']);
    });

    it('View 以外のモードでは Ctrl+V で浮かせない', () => {
      const store = setup();
      selectFirstWire(store);
      fireEvent.keyDown(grid(), ctrl('KeyC'));
      fireEvent.click(screen.getByRole('button', { name: 'Positive' }));
      fireEvent.mouseMove(cellEl(3, 3));
      fireEvent.keyDown(grid(), ctrl('KeyV'));
      expect(ghostCells()).toEqual([]);
    });

    describe('Figma のキーマップの Space+ドラッグ', () => {
      function setupFigma() {
        const store = setup();
        act(() => store.set(keymapPresetIdAtom, 'figma'));
        return store;
      }

      function leftDrag(): void {
        fireEvent.mouseDown(cellEl(3, 3), {
          button: 0,
          clientX: 100,
          clientY: 100,
        });
        act(() => {
          window.dispatchEvent(
            new MouseEvent('mousemove', { clientX: 70, clientY: 100 })
          );
          window.dispatchEvent(new MouseEvent('mouseup'));
        });
      }

      const offsetX = (store: ReturnType<typeof createStore>) =>
        asCircuitPanel(store.get(panelsAtom)[0]).viewportOffset.x;

      it('Space を押している間の左ドラッグでパンする', () => {
        const store = setupFigma();
        const before = offsetX(store);
        fireEvent.keyDown(grid(), { key: ' ', code: 'Space' });
        leftDrag();
        expect(offsetX(store)).toBe(before + 30);
      });

      it.each([
        ['Space を離した', (el: Element) => fireEvent.keyUp(el, { key: ' ' })],
        ['グリッドからフォーカスが外れた', (el: Element) => fireEvent.blur(el)],
      ])('%s後の左ドラッグはパンしない', (_, release) => {
        const store = setupFigma();
        const before = offsetX(store);
        fireEvent.keyDown(grid(), { key: ' ', code: 'Space' });
        release(grid());
        leftDrag();
        expect(offsetX(store)).toBe(before);
      });
    });

    it('UI パーツのボタンの上で始めた中ボタンのドラッグもパンになる', () => {
      const store = createStore();
      store.set(projectAtom, {
        wires: [],
        components: [{ type: 'toggle_btn', target: [3, 3] }],
      });
      const factory = new SimulatorFactoryStub();
      renderContainer(store, new CircuitValidatorStub(), factory);
      fireEvent.click(screen.getByRole('button', { name: 'play' }));
      const before = asCircuitPanel(store.get(panelsAtom)[0]).viewportOffset;
      fireEvent.mouseDown(
        screen.getByRole('button', { name: 'Toggle button (3, 3)' }),
        { button: 1, clientX: 100, clientY: 100 }
      );
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 100, clientY: 60 })
        );
      });
      expect(asCircuitPanel(store.get(panelsAtom)[0]).viewportOffset).toEqual({
        x: before.x,
        y: before.y + 40,
      });
    });

    it('浮かせている間の Ctrl+V は、ポインタの位置に置き換える', () => {
      const store = setup();
      selectFirstWire(store);
      fireEvent.keyDown(grid(), ctrl('KeyC'));
      fireEvent.mouseMove(cellEl(3, 3));
      fireEvent.keyDown(grid(), ctrl('KeyV'));
      fireEvent.mouseMove(cellEl(8, 4));
      fireEvent.keyDown(grid(), ctrl('KeyV'));
      expect(ghostCells()).toEqual(['8,4', '9,4']);
    });

    it('Delete で選択したセルのワイヤを消す', () => {
      const store = setup();
      selectFirstWire(store);
      fireEvent.keyDown(grid(), { key: 'Delete', code: 'Delete' });
      expect(store.get(projectAtom).wires).toEqual([project.wires[1]]);
    });

    it('View の Escape で選択を解除する', () => {
      const store = setup();
      selectFirstWire(store);
      fireEvent.keyDown(grid(), { key: 'Escape', code: 'Escape' });
      expect(store.get(viewSelectedCellsAtom)).toEqual([]);
    });

    it('Ctrl+A で全セルを選択し、ページの全選択はさせない', () => {
      const store = setup();
      const notPrevented = fireEvent.keyDown(grid(), ctrl('KeyA'));
      expect(notPrevented).toBe(false);
      expect(store.get(viewSelectedCellsAtom)).toHaveLength(4);
    });

    it('? でヘルプを開く', () => {
      const store = setup();
      fireEvent.keyDown(grid(), { key: '?', code: 'Slash', shiftKey: true });
      expect(store.get(helpOpenAtom)).toBe(true);
    });

    it('中ボタンのドラッグでパンし、直後の左クリックを捨てない（フラグが残っていたバグの再現）', () => {
      const store = setup('positive');
      const before = asCircuitPanel(store.get(panelsAtom)[0]).viewportOffset;
      fireEvent.mouseDown(cellEl(3, 3), {
        button: 1,
        clientX: 100,
        clientY: 100,
      });
      act(() => {
        window.dispatchEvent(
          new MouseEvent('mousemove', { clientX: 70, clientY: 100 })
        );
      });
      expect(asCircuitPanel(store.get(panelsAtom)[0]).viewportOffset).toEqual({
        x: before.x + 30,
        y: before.y,
      });
      fireEvent.mouseUp(cellEl(3, 3), { button: 1 });
      clickCell(5, 1);
      clickCell(2, 1);
      expect(store.get(projectAtom).wires).toContainEqual({
        s: [5, 1],
        d: [2, 1],
        k: 'p',
      });
    });

    it('メニューの項目にショートカットを添える', () => {
      const store = setup();
      selectFirstWire(store);
      fireEvent.contextMenu(cellEl(1, 1));
      expect(screen.getByRole('menuitem', { name: 'Copy' })).toHaveAttribute(
        'data-shortcut',
        'Ctrl+C'
      );
      expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveAttribute(
        'data-shortcut',
        'Delete'
      );
    });
  });

  describe('シミュレーション中のボタン操作', () => {
    const project: CircuitJson = {
      wires: [{ s: [1, 1], d: [2, 1], k: 'p' }],
      components: [
        { type: 'toggle_btn', target: [1, 1] },
        { type: 'cell_light', target: [2, 1] },
      ],
    };

    it('View モードでボタンを押すと setInteractiveInput が呼ばれ、編集モードには切り替えられない', () => {
      const store = createStore();
      store.set(projectAtom, project);
      const factory = new SimulatorFactoryStub();
      renderContainer(store, new CircuitValidatorStub(), factory);
      fireEvent.click(screen.getByRole('button', { name: 'play' }));

      const button = screen.getByRole('button', {
        name: 'Toggle button (1, 1)',
      });
      fireEvent.pointerDown(button, { button: 0 });
      fireEvent.pointerUp(button, { button: 0 });
      const sim = factory.createdSimulators[0];
      expect(sim.interactiveInputCalls).toEqual([
        { path: '', x: 1, y: 1, value: true },
      ]);

      // シミュレーション中は編集モード（Positive など）に切り替えられない
      expect(screen.getByRole('button', { name: 'Positive' })).toBeDisabled();
    });
  });
});

describe('CircuitContainer（シミュレーション中の編集の禁止）', () => {
  const project: CircuitJson = {
    wires: [{ s: [1, 1], d: [2, 1], k: 'p' }],
    defs: { unused: { wires: [], in: [[0, 0]], out: [[1, 0]] } },
  };

  function setupRunning(mode: EditorMode = 'view') {
    const store = withMode(createStore(), mode);
    store.set(projectAtom, project);
    renderContainer(
      store,
      new CircuitValidatorStub(),
      new SimulatorFactoryStub()
    );
    fireEvent.click(screen.getByRole('button', { name: 'play' }));
    return store;
  }

  it('停止中は stop を無効にする', () => {
    renderContainer(createStore());
    expect(screen.getByRole('button', { name: 'stop' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'reset' })).toBeNull();
  });

  it('実行中・一時停止中は編集モードを無効にして View として扱い、stop で元のモードに戻す', () => {
    setupRunning('positive');
    for (const status of ['running', 'paused'] as const) {
      if (status === 'paused') {
        fireEvent.click(screen.getByRole('button', { name: 'pause' }));
      }
      const positive = screen.getByRole('button', { name: 'Positive' });
      expect(positive).toBeDisabled();
      expect(positive).toHaveAttribute('title', EDIT_LOCK_MESSAGES.simulation);
      expect(screen.getByRole('button', { name: 'View' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    }

    fireEvent.click(screen.getByRole('button', { name: 'stop' }));
    expect(screen.getByRole('button', { name: 'Positive' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Positive' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('一時停止中は選択を Delete キーで消さない', () => {
    const store = setupRunning();
    fireEvent.click(screen.getByRole('button', { name: 'pause' }));
    act(() => {
      store.set(viewSelectedCellsAtom, [
        { x: 1, y: 1 },
        { x: 2, y: 1 },
      ]);
    });
    const grid = document
      .querySelector('[data-cell="0,0"]')!
      .closest('[tabindex="0"]')!;
    fireEvent.keyDown(grid, { key: 'Delete' });
    expect(store.get(projectAtom).wires).toEqual(project.wires);
  });

  // 「+ 追加」・定義の削除が disabled になると onClick が呼ばれないので、押して ErrorPopup を期待する
  // 旧テスト（実行中はサブ回路の追加・削除を拒否し、理由を出す）を、disabled と title の確認に置き換えた（I-9）
  it('実行中はサイドバーの回路の「+ 追加」と定義の削除が無効で、理由が title に出る。「+ コンソールを追加」は有効', () => {
    const store = setupRunning();
    for (const name of ['+ 追加', 'unused を削除']) {
      const button = screen.getByRole('button', { name });
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute('title', EDIT_LOCK_MESSAGES.simulation);
    }
    fireEvent.click(screen.getByRole('button', { name: 'unused を削除' }));
    expect(Object.keys(store.get(projectAtom).defs ?? {})).toEqual(['unused']);
    expect(
      screen.getByRole('button', { name: '+ コンソールを追加' })
    ).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'stop' }));
    expect(screen.getByRole('button', { name: '+ 追加' })).toBeEnabled();
    expect(
      screen.getByRole('button', { name: 'unused を削除' })
    ).not.toHaveAttribute('title', EDIT_LOCK_MESSAGES.simulation);
  });

  describe('Inspector・メニュー・キー操作', () => {
    // inv0（入力 (1,0)、出力 (2,0)）と、ポートのないモジュール empty。コンソール panel
    const moduleProject: CircuitJson = {
      wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
      modules: [
        { name: 'inv0', def: 'inverter', in: [[1, 0]], out: [[2, 0]] },
        { name: 'empty', def: 'inverter', in: [], out: [] },
      ],
      defs: { inverter: { wires: [], in: [[0, 0]], out: [[3, 0]] } },
      consoles: [{ name: 'panel', viewport: [16, 9], components: [] }],
    };

    function setup(): ReturnType<typeof createStore> {
      const store = createStore();
      store.set(projectAtom, moduleProject);
      renderContainer(
        store,
        new CircuitValidatorStub(),
        new SimulatorFactoryStub()
      );
      return store;
    }

    function pause(): void {
      fireEvent.click(screen.getByRole('button', { name: 'play' }));
      fireEvent.click(screen.getByRole('button', { name: 'pause' }));
    }

    function moduleHit(index: number): Element {
      const hit = document.querySelector(
        `[data-module-index="${index}"] [data-module-hit]`
      );
      expect(hit).not.toBeNull();
      return hit!;
    }

    function pressModule(index: number): void {
      fireEvent.mouseDown(moduleHit(index), { button: 0 });
      fireEvent.mouseUp(moduleHit(index), { button: 0 });
    }

    function inspector(): HTMLElement {
      return screen.getByRole('complementary', { name: 'Inspector' });
    }

    function expectLocked(el: HTMLElement): void {
      expect(el).toBeDisabled();
      expect(el).toHaveAttribute('title', EDIT_LOCK_MESSAGES.simulation);
    }

    it('一時停止中、モジュールの名前・幅・出力列のずれ・削除が無効で、理由が title に出る。「定義を開く」は有効。stop で有効に戻る', () => {
      setup();
      pause();
      pressModule(0);
      const panel = inspector();
      const controls = () => [
        within(panel).getByLabelText('インスタンス名'),
        within(panel).getByLabelText('幅'),
        within(panel).getByLabelText('出力列のずれ'),
        within(panel).getByRole('button', { name: '削除' }),
      ];
      for (const el of controls()) expectLocked(el);
      expect(
        within(panel).getByRole('button', { name: '定義を開く' })
      ).toBeEnabled();

      fireEvent.click(screen.getByRole('button', { name: 'stop' }));
      for (const el of controls()) {
        expect(el).toBeEnabled();
        expect(el).not.toHaveAttribute('title');
      }
    });

    it('一時停止中、定義のタブの入力ポート・出力ポート・「名前を変更」が無効', () => {
      setup();
      pause();
      const list = screen.getByRole('navigation', { name: '回路一覧' });
      fireEvent.click(
        within(list).getByRole('button', { name: /^inverter 1/ })
      );
      const panel = inspector();
      expect(panel).toHaveTextContent('定義');
      expectLocked(within(panel).getByLabelText('入力ポート'));
      expectLocked(within(panel).getByLabelText('出力ポート'));
      expectLocked(within(panel).getByRole('button', { name: '名前を変更' }));
    });

    it('一時停止中、Main の Inspector のポートのないモジュールの「削除」が無効', () => {
      const store = setup();
      pause();
      const remove = within(inspector()).getByRole('button', {
        name: 'empty : inverter を削除',
      });
      expectLocked(remove);
      fireEvent.click(remove);
      expect(store.get(projectAtom).modules).toHaveLength(2);
    });

    it('一時停止中、モジュールのメニューの名前の変更・削除が無効', () => {
      setup();
      pause();
      fireEvent.contextMenu(moduleHit(0));
      const menu = screen.getByRole('menu', { name: 'モジュール操作' });
      for (const name of ['名前を変更', '削除', 'ワイヤごと削除']) {
        expect(within(menu).getByRole('menuitem', { name })).toBeDisabled();
      }
      expect(
        within(menu).getByRole('menuitem', { name: '定義を開く' })
      ).toBeEnabled();
    });

    it('一時停止中、選んだモジュールを矢印キーで動かそうとしても、位置が変わらない', () => {
      const store = setup();
      pause();
      pressModule(0);
      const grid = document
        .querySelector('[data-cell="0,0"]')!
        .closest('[tabindex="0"]')!;
      fireEvent.keyDown(grid, { key: 'ArrowDown' });
      expect(store.get(projectAtom).modules![0]).toEqual(
        moduleProject.modules![0]
      );
    });

    it('一時停止中もコンソールの編集（表示名の変更）はできる', () => {
      const store = setup();
      pause();
      const list = screen.getByRole('navigation', { name: 'コンソール一覧' });
      fireEvent.click(within(list).getByRole('button', { name: 'panel' }));
      const title = within(inspector()).getByLabelText('表示名');
      fireEvent.change(title, { target: { value: '入力パネル' } });
      fireEvent.blur(title);
      expect(store.get(projectAtom).consoles![0].title).toBe('入力パネル');
    });

    it('幅の下書きを確定する前に開始すると、欄が今の幅に戻り、stop の後に blur しても形は変わらない', () => {
      const store = setup();
      pressModule(0);
      const width = within(inspector()).getByLabelText('幅');
      act(() => width.focus());
      fireEvent.change(width, { target: { value: '3' } });
      expect(width).toHaveValue(3);

      fireEvent.click(screen.getByRole('button', { name: 'play' }));
      expect(width).toHaveValue(1);

      fireEvent.click(screen.getByRole('button', { name: 'stop' }));
      fireEvent.blur(width);
      expect(store.get(projectAtom).modules![0]).toEqual(
        moduleProject.modules![0]
      );
    });
  });
});

describe('CircuitContainer（UI パーツのドラッグ）', () => {
  const project: CircuitJson = {
    wires: [{ s: [1, 1], d: [2, 1], k: 'p' }],
    components: [
      { type: 'toggle_btn', target: [1, 1] },
      { type: 'cell_light', target: [2, 1] },
    ],
  };

  function setup(): ReturnType<typeof createStore> {
    const store = createStore();
    store.set(projectAtom, project);
    renderContainer(
      store,
      new CircuitValidatorStub(),
      new SimulatorFactoryStub()
    );
    return store;
  }

  function cellEl(x: number, y: number): Element {
    const el = document.querySelector(`[data-cell="${x},${y}"]`);
    expect(el).not.toBeNull();
    return el!;
  }

  function part(kind: string): Element {
    const el = document.querySelector(`[data-part="${kind}"]`);
    expect(el).not.toBeNull();
    return el!;
  }

  /** kind のパーツを押して (x, y) のマスまで動かして離す */
  function dragPart(kind: string, x: number, y: number): void {
    fireEvent.mouseDown(part(kind), { button: 0 });
    fireEvent.mouseMove(cellEl(x, y));
    fireEvent.mouseUp(cellEl(x, y), { button: 0 });
  }

  it('View モードでボタン・ライトをドラッグすると、離したマスへ動かす（components の順は保つ）', () => {
    const store = setup();
    dragPart('toggle_btn', 4, 3);
    dragPart('cell_light', 5, 3);
    expect(store.get(projectAtom).components).toEqual([
      { type: 'toggle_btn', target: [4, 3] },
      { type: 'cell_light', target: [5, 3] },
    ]);
  });

  it('ボタンを置けないマス（入力ワイヤのあるマス）へは動かさず、理由を出す', () => {
    const store = setup();
    dragPart('toggle_btn', 2, 1);
    expect(store.get(projectAtom).components).toEqual(project.components);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'ボタンのセルにはワイヤを入力できません'
    );
  });

  it('動かさずに離すと、そのマスを選択する', () => {
    const store = setup();
    fireEvent.mouseDown(part('toggle_btn'), { button: 0 });
    fireEvent.mouseUp(part('toggle_btn'), { button: 0 });
    fireEvent.click(part('toggle_btn'));
    expect(store.get(viewSelectedCellsAtom)).toEqual([{ x: 1, y: 1 }]);
  });

  it('View 以外のモード・シミュレーション中はドラッグで動かせない', () => {
    const store = setup();
    act(() => store.set(editorModeAtom, 'positive'));
    expect(document.querySelector('[data-part-draggable]')).toBeNull();

    act(() => store.set(editorModeAtom, 'view'));
    expect(document.querySelectorAll('[data-part-draggable]')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'play' }));
    expect(document.querySelector('[data-part-draggable]')).toBeNull();
    dragPart('cell_light', 5, 3);
    expect(store.get(projectAtom).components).toEqual(project.components);
  });
});

describe('左右の領域の幅の変更', () => {
  it('サイドバーと Inspector の境界をドラッグして幅を変えられる', () => {
    renderContainer(createStore());
    const sidebarHandle = screen.getByRole('separator', {
      name: 'サイドバーの幅',
    });
    const inspectorHandle = screen.getByRole('separator', {
      name: 'Inspector の幅',
    });
    // 境界のハンドルは、幅を変える領域（サイドバー・Inspector）と同じ枠の中にある
    expect(
      within(sidebarHandle.parentElement!).getByRole('navigation', {
        name: '回路一覧',
      })
    ).toBeDefined();
    expect(
      within(inspectorHandle.parentElement!).getByRole('complementary', {
        name: 'Inspector',
      })
    ).toBeDefined();

    fireEvent.pointerDown(sidebarHandle, { button: 0, clientX: 180 });
    fireEvent.pointerMove(sidebarHandle, { clientX: 260 });
    fireEvent.pointerUp(sidebarHandle, { clientX: 260 });
    expect(sidebarHandle).toHaveAttribute('aria-valuenow', '260');

    fireEvent.pointerDown(inspectorHandle, { button: 0, clientX: 800 });
    fireEvent.pointerMove(inspectorHandle, { clientX: 700 });
    fireEvent.pointerUp(inspectorHandle, { clientX: 700 });
    expect(inspectorHandle).toHaveAttribute('aria-valuenow', '340');
  });
});
