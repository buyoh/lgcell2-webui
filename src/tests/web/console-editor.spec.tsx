import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  CircuitJson,
  ConsoleComponentJson,
  ConsoleJson,
} from 'lgcell2-core';
import { CircuitContainer } from '../../web/containers/CircuitContainer';
import { projectAtom } from '../../web/stores/projectAtom';
import { activePanelIdAtom, panelsAtom } from '../../web/stores/panelAtom';
import { getConsole } from '../../web/utils/console-store';
import { renameModule } from '../../web/services/circuitOperations';
import { applyCircuitInput } from '../../web/utils/circuitResolver';
import { MAIN_CIRCUIT_REF } from '../../web/types/circuit';
import { PRESS_REASON } from '../../web/services/console-display';
import type { ISimulatorFactory } from '../../web/services/simulationService';
import { TICK_INTERVAL_MS } from '../../web/hooks/useSimulation';
import {
  SimulatorFactoryStub,
  failingSimulatorFactory,
} from './fixtures/simulator-stub';
import { CircuitValidatorStub } from './fixtures/circuit-validator-stub';
import { installFixedSizeResizeObserver } from './fixtures/fixed-size-resize-observer';
import { EDIT_LOCK_MESSAGES } from '../../web/services/edit-lock-messages';

installFixedSizeResizeObserver();

/*
 * コンソールの追加・編集・実行の機能テスト（サイドバー・タブ・ConsoleContainer・Inspector・useSimulation を組み立てる）。
 * jsdom では座標を測れない（getBoundingClientRect が 0）ので、ドラッグは Unit テスト（dragPreview）で確かめ、
 * ここでは矢印キーと Inspector で位置を変える
 */

type Store = ReturnType<typeof createStore>;

function renderApp(
  store: Store,
  factory: ISimulatorFactory = failingSimulatorFactory()
): void {
  render(
    <Provider store={store}>
      <CircuitContainer
        simulatorFactory={factory}
        circuitValidator={new CircuitValidatorStub()}
      />
    </Provider>
  );
}

function storeWith(project: CircuitJson): Store {
  const store = createStore();
  store.set(projectAtom, project);
  return store;
}

function layoutOf(store: Store, name = 'console'): ConsoleJson | undefined {
  return getConsole(store.get(projectAtom), { name });
}

function componentEl(index: number): Element {
  const el = document.querySelector(`[data-console-component="${index}"]`);
  expect(el).not.toBeNull();
  return el!;
}

/** ライトの灯りの図形の要素（当たり判定の .area も rect なので、データ属性で探す） */
function lampShapeEl(index: number): Element {
  const el = componentEl(index).querySelector('[data-console-light-shape]');
  expect(el).not.toBeNull();
  return el!;
}

function consoleArea(): HTMLElement {
  return document.querySelector('[data-console-area]') as HTMLElement;
}

/** サイドバーのコンソール一覧 */
function consoleList(): HTMLElement {
  return screen.getByRole('navigation', { name: 'コンソール一覧' });
}

/** コンソールのある project を入れ、そのコンソールのタブを開く */
function openConsoleFromSidebar(name: string): void {
  fireEvent.click(within(consoleList()).getByRole('button', { name }));
}

const withButtons: CircuitJson = {
  wires: [{ s: [0, 0], d: [2, 0], k: 'p' }],
  components: [
    { type: 'toggle_btn', target: [0, 0] },
    { type: 'push_btn', target: [0, 2] },
    { type: 'cell_light', target: [2, 0] },
  ],
};

afterEach(() => {
  vi.useRealTimers();
});

describe('コンソールの追加・削除・タブ', () => {
  it('サイドバーから追加すると、編集モードのコンソールタブで開き、ツールバーのグリッドの編集は無効になる', () => {
    const store = storeWith({ wires: [] });
    renderApp(store);
    fireEvent.click(screen.getByRole('button', { name: '+ コンソールを追加' }));

    expect(layoutOf(store)).toEqual({
      name: 'console',
      viewport: [16, 9],
      components: [],
    });
    const tabs = screen.getByRole('navigation', { name: '開いているタブ' });
    expect(within(tabs).getByRole('img', { name: 'コンソール' })).toBeDefined();
    expect(screen.getByRole('button', { name: '編集' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: 'View' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'View' })).toHaveAttribute(
      'title',
      EDIT_LOCK_MESSAGES.consoleTab
    );
  });

  it('2 つ目は別の名前（console-2）で追加される', () => {
    const store = storeWith({ wires: [] });
    renderApp(store);
    const add = screen.getByRole('button', { name: '+ コンソールを追加' });
    fireEvent.click(add);
    fireEvent.click(add);
    expect(store.get(projectAtom).consoles?.map((c) => c.name)).toEqual([
      'console',
      'console-2',
    ]);
  });

  it('部品のあるコンソールの削除は確認ダイアログを出し、確定するとタブも閉じる', () => {
    const store = storeWith({
      ...withButtons,
      consoles: [
        {
          name: 'panel',
          title: '入力',
          viewport: [16, 9],
          components: [
            { type: 'button', pos: [0, 0], size: [2, 2], target: [0, 0] },
          ],
        },
      ],
    });
    renderApp(store);
    openConsoleFromSidebar('入力');
    expect(store.get(panelsAtom).some((p) => p.kind === 'console')).toBe(true);

    fireEvent.click(
      within(consoleList()).getByRole('button', { name: '入力 を削除' })
    );
    const dialog = screen.getByRole('dialog', { name: 'コンソールの削除' });
    fireEvent.click(within(dialog).getByRole('button', { name: '削除' }));

    expect(store.get(projectAtom).consoles).toBeUndefined();
    expect(store.get(panelsAtom).some((p) => p.kind === 'console')).toBe(false);
  });

  it('部品のあるコンソールは操作モード、空のコンソールは編集モードで開く', () => {
    const store = storeWith({
      ...withButtons,
      consoles: [
        {
          name: 'a',
          viewport: [16, 9],
          components: [
            { type: 'button', pos: [0, 0], size: [2, 2], target: [0, 0] },
          ],
        },
        { name: 'b', viewport: [16, 9] },
      ],
    });
    renderApp(store);
    openConsoleFromSidebar('a');
    expect(screen.getByRole('button', { name: '操作' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    openConsoleFromSidebar('b');
    expect(screen.getByRole('button', { name: '編集' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });
});

describe('レイアウトの編集', () => {
  function setupEdit(project: CircuitJson = withButtons): Store {
    const store = storeWith(project);
    renderApp(store);
    fireEvent.click(screen.getByRole('button', { name: '+ コンソールを追加' }));
    return store;
  }

  it('回路にボタンがなければ、パレットのボタンは理由付きで無効', () => {
    setupEdit({ wires: [] });
    const add = screen.getByRole('button', { name: '+ ボタン' });
    expect(add).toBeDisabled();
    expect(add).toHaveAttribute('title', '回路にボタンがありません');
    expect(screen.getByRole('button', { name: '+ ウィンドウ' })).toBeEnabled();
  });

  it('パレットで部品を中央に足して選択し、まだ使っていない参照先を優先する', () => {
    const store = setupEdit();
    const addButton = screen.getByRole('button', { name: '+ ボタン' });
    fireEvent.click(addButton);
    fireEvent.click(addButton);
    expect(layoutOf(store)!.components).toEqual([
      { type: 'button', pos: [7, 3.5], size: [2, 2], target: [0, 0] },
      { type: 'button', pos: [7, 3.5], size: [2, 2], target: [0, 2] },
    ]);
    const inspector = screen.getByRole('complementary', { name: 'Inspector' });
    expect(within(inspector).getByText('#1 ボタン')).toBeDefined();
  });

  it('矢印キーで刻み（既定 0.5）だけ動かし、Delete で消す', () => {
    const store = setupEdit();
    fireEvent.click(screen.getByRole('button', { name: '+ ライト' }));
    fireEvent.keyDown(consoleArea(), { key: 'ArrowRight' });
    fireEvent.keyDown(consoleArea(), { key: 'ArrowUp' });
    expect(layoutOf(store)!.components![0].pos).toEqual([8, 3.5]);

    fireEvent.keyDown(consoleArea(), { key: 'Delete' });
    expect(layoutOf(store)!.components).toEqual([]);
  });

  it('部品のクリックで選択し、何もない所のクリックで選択を解除する', () => {
    const store = setupEdit();
    fireEvent.click(screen.getByRole('button', { name: '+ ウィンドウ' }));
    fireEvent.pointerDown(
      document.querySelector('[data-console-background]')!,
      { button: 0 }
    );
    expect(document.querySelector('[data-console-selection]')).toBeNull();
    fireEvent.pointerDown(componentEl(0), { button: 0 });
    expect(
      document.querySelector('[data-console-selection="0"]')
    ).not.toBeNull();
    expect(layoutOf(store)!.components).toHaveLength(1);
  });

  it('Inspector で位置・大きさ・ラベルを変え、はみ出す値は理由を出して拒否する', () => {
    const store = setupEdit();
    fireEvent.click(screen.getByRole('button', { name: '+ ボタン' }));
    const inspector = screen.getByRole('complementary', { name: 'Inspector' });

    const x = within(inspector).getByLabelText('位置 x');
    fireEvent.change(x, { target: { value: '1.5' } });
    fireEvent.keyDown(x, { key: 'Enter' });
    expect(layoutOf(store)!.components![0].pos).toEqual([1.5, 3.5]);

    const w = within(inspector).getByLabelText('幅');
    fireEvent.change(w, { target: { value: '20' } });
    fireEvent.keyDown(w, { key: 'Enter' });
    expect(layoutOf(store)!.components![0].size).toEqual([2, 2]);
    expect(within(inspector).getByRole('alert').textContent).toBe(
      'ビューポートからはみ出します'
    );

    const label = within(inspector).getByLabelText('ラベル');
    fireEvent.change(label, { target: { value: 'A' } });
    fireEvent.blur(label);
    expect(layoutOf(store)!.components![0].label).toBe('A');
    fireEvent.change(label, { target: { value: '' } });
    fireEvent.blur(label);
    expect(layoutOf(store)!.components![0]).not.toHaveProperty('label');
  });

  it('Inspector で参照先・表示に使うライト・領域を変える。min > max は拒否する', () => {
    const store = setupEdit();
    fireEvent.click(screen.getByRole('button', { name: '+ ボタン' }));
    const inspector = screen.getByRole('complementary', { name: 'Inspector' });

    fireEvent.change(within(inspector).getByLabelText('参照先'), {
      target: { value: JSON.stringify(['', 0, 2]) },
    });
    fireEvent.change(within(inspector).getByLabelText('表示に使うライト'), {
      target: { value: JSON.stringify(['', 2, 0]) },
    });
    expect(layoutOf(store)!.components![0]).toMatchObject({
      target: [0, 2],
      light: { target: [2, 0] },
    });

    fireEvent.click(screen.getByRole('button', { name: '+ ウィンドウ' }));
    const maxX = within(inspector).getByLabelText('領域 max x');
    fireEvent.change(maxX, { target: { value: '-5' } });
    fireEvent.blur(maxX);
    expect(within(inspector).getByRole('alert').textContent).toBe(
      '領域の min は max 以下にしてください'
    );
  });

  it('Inspector でライトの形を変える。円は shape のキーを消し、操作モードでは変えられない', () => {
    const store = setupEdit();
    fireEvent.click(screen.getByRole('button', { name: '+ ライト' }));
    const inspector = screen.getByRole('complementary', { name: 'Inspector' });
    const shape = within(inspector).getByLabelText('形');
    // 追加したライトは shape を持たず、円で描く
    expect(layoutOf(store)!.components![0]).not.toHaveProperty('shape');
    expect(shape).toHaveValue('circle');
    expect(lampShapeEl(0).tagName).toBe('circle');

    fireEvent.change(shape, { target: { value: 'rect' } });
    expect(layoutOf(store)!.components![0]).toMatchObject({ shape: 'rect' });
    expect(lampShapeEl(0).tagName).toBe('rect');
    expect(lampShapeEl(0)).toHaveAttribute('data-console-light-shape', 'rect');

    fireEvent.change(shape, { target: { value: 'circle' } });
    expect(layoutOf(store)!.components![0]).not.toHaveProperty('shape');
    expect(lampShapeEl(0).tagName).toBe('circle');

    // 選択はモードの切り替えで保たれる。操作モードの Inspector は読み取り専用
    fireEvent.click(screen.getByRole('button', { name: '操作' }));
    expect(within(inspector).getByLabelText('形')).toBeDisabled();
  });

  it('ビューポートを縮めて部品がはみ出すなら拒否する', () => {
    const store = setupEdit();
    fireEvent.click(screen.getByRole('button', { name: '+ ウィンドウ' }));
    fireEvent.pointerDown(
      document.querySelector('[data-console-background]')!,
      { button: 0 }
    );
    const inspector = screen.getByRole('complementary', { name: 'Inspector' });
    const width = within(inspector).getByLabelText('ビューポートの幅');
    fireEvent.change(width, { target: { value: '4' } });
    fireEvent.keyDown(width, { key: 'Enter' });
    expect(layoutOf(store)!.viewport).toEqual([16, 9]);
    expect(within(inspector).getByRole('alert').textContent).toBe(
      'はみ出す部品があります: #0 ウィンドウ'
    );
  });

  it('重なり順の変更で配列の順が変わり、選択が追従する', () => {
    const store = setupEdit();
    fireEvent.click(screen.getByRole('button', { name: '+ ボタン' }));
    fireEvent.click(screen.getByRole('button', { name: '+ ライト' }));
    fireEvent.click(screen.getByRole('button', { name: '最背面へ' }));
    expect(layoutOf(store)!.components!.map((c) => c.type)).toEqual([
      'light',
      'button',
    ]);
    expect(
      document.querySelector('[data-console-selection="0"]')
    ).not.toBeNull();
  });
});

describe('回路の編集との関係', () => {
  const project: CircuitJson = {
    ...withButtons,
    consoles: [
      {
        name: 'c',
        viewport: [16, 9],
        components: [
          { type: 'light', pos: [0, 0], size: [1, 1], target: [2, 0] },
        ],
      },
    ],
  };

  it('UI パーツを消すと参照先が宙に浮いて問題が出るが、シミュレーションは開始できる', () => {
    const store = storeWith(project);
    const factory = new SimulatorFactoryStub();
    renderApp(store, factory);
    openConsoleFromSidebar('c');
    act(() => {
      store.set(
        projectAtom,
        applyCircuitInput(store.get(projectAtom), MAIN_CIRCUIT_REF, {
          wires: withButtons.wires,
          components: withButtons.components!.slice(0, 2),
        })
      );
    });
    expect(componentEl(0)).toHaveAttribute('aria-invalid', 'true');
    expect(
      within(consoleList()).getByRole('img', { name: /問題/ })
    ).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'play' }));
    expect(factory.createdSimulators).toHaveLength(1);
    // シミュレーション入力にコンソールを入れない
    expect(factory.createdInputs[0]).not.toHaveProperty('consoles');
    // 回路の編集（applyCircuitInput）でコンソールは失われない
    expect(store.get(projectAtom).consoles).toHaveLength(1);
  });

  it('モジュールの改名で、コンソールの instance（定義の中のモジュールを含む）が追従する', () => {
    const nested: CircuitJson = {
      wires: [],
      modules: [{ name: 'top', def: 'outer', in: [[0, 0]], out: [[3, 0]] }],
      defs: {
        outer: {
          wires: [],
          in: [[0, 0]],
          out: [[5, 0]],
          modules: [{ name: 'mid', def: 'panel', in: [[1, 0]], out: [[4, 0]] }],
        },
        panel: {
          wires: [],
          in: [[0, 0]],
          out: [[3, 0]],
          components: [{ type: 'toggle_btn', target: [1, 0] }],
        },
      },
      consoles: [
        {
          name: 'c',
          viewport: [16, 9],
          components: [
            {
              type: 'button',
              pos: [0, 0],
              size: [1, 1],
              target: [1, 0],
              instance: 'top/mid',
            },
          ],
        },
      ],
    };
    const renamed = renameModule(nested, { main: false, id: 'outer' }, 0, 'M');
    expect(renamed.consoles![0].components![0]).toMatchObject({
      instance: 'top/M',
    });
    const top = renameModule(renamed, MAIN_CIRCUIT_REF, 0, 'T');
    expect(top.consoles![0].components![0]).toMatchObject({
      instance: 'T/M',
    });
    // 名前を消す改名では書き換えない（参照は宙に浮く）
    const unnamed = renameModule(top, MAIN_CIRCUIT_REF, 0, null);
    expect(unnamed.consoles![0].components![0]).toMatchObject({
      instance: 'T/M',
    });
  });
});

describe('操作モード', () => {
  const consoleLayout: ConsoleJson = {
    name: 'c',
    viewport: [16, 9],
    components: [
      { type: 'button', pos: [0, 0], size: [2, 2], target: [0, 0] },
      { type: 'button', pos: [3, 0], size: [2, 2], target: [0, 2] },
      { type: 'light', pos: [6, 0], size: [1, 1], target: [2, 0] },
      {
        type: 'button',
        pos: [8, 0],
        size: [2, 2],
        target: [1, 0],
        instance: 'p',
      },
      {
        type: 'window',
        pos: [10, 0],
        size: [6, 4],
        region: { min: [0, 0], max: [3, 3] },
      },
      { type: 'light', pos: [0, 5], size: [1, 1], target: [4, 4] },
      {
        type: 'button',
        pos: [3, 5],
        size: [2, 2],
        target: [0, 2],
        light: { target: [2, 0] },
      },
      // 7 セグメントのような細長い長方形のライト
      {
        type: 'light',
        pos: [6, 5],
        size: [1.2, 0.3],
        target: [2, 0],
        shape: 'rect',
      },
      // 生成物の型は null・未知の値を許さないが、読み込んだ JSON をそのまま持つので届きうる
      {
        type: 'light',
        pos: [8, 5],
        size: [1, 1],
        target: [2, 0],
        shape: null,
      } as unknown as ConsoleComponentJson,
      {
        type: 'light',
        pos: [10, 5],
        size: [1, 1],
        target: [2, 0],
        shape: 'triangle',
      } as unknown as ConsoleComponentJson,
    ],
  };
  const project: CircuitJson = {
    ...withButtons,
    components: [
      ...withButtons.components!,
      { type: 'cell_color3_light', target: [4, 4] },
    ],
    modules: [{ name: 'p', def: 'panel', in: [[10, 0]], out: [[13, 0]] }],
    defs: {
      panel: {
        wires: [],
        in: [[0, 0]],
        out: [[3, 0]],
        components: [{ type: 'toggle_btn', target: [1, 0] }],
      },
    },
    consoles: [consoleLayout],
  };

  function setupOperate(startBeforeOpen = false): {
    store: Store;
    factory: SimulatorFactoryStub;
  } {
    const store = storeWith(project);
    const factory = new SimulatorFactoryStub()
      .withStates(
        {
          wires: project.wires,
          components: project.components,
          modules: project.modules,
        },
        [
          { x: 0, y: 0, value: true },
          { x: 2, y: 0, value: true },
          { x: 0, y: 2, value: false },
          // color3: R=1, G=0, B=1 → 5（マゼンタ）
          { x: 4, y: 4, value: true },
          { x: 5, y: 4, value: false },
          { x: 4, y: 5, value: true },
        ]
      )
      .withInstanceButtons([
        { instance: 'p', x: 1, y: 0, kind: 'toggle_btn', value: false },
      ]);
    renderApp(store, factory);
    if (startBeforeOpen) {
      fireEvent.click(screen.getByRole('button', { name: 'play' }));
    }
    openConsoleFromSidebar('c');
    return { store, factory };
  }

  it('停止中は押せず理由を出し、ライトは消灯', () => {
    setupOperate();
    const button = screen.getByRole('button', { name: /^#0 ボタン/ });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button.querySelector('title')!.textContent).toContain(
      PRESS_REASON.stopped
    );
    expect(componentEl(2)).toHaveAttribute('data-lamp', 'none');
  });

  it('開始するとルートとインスタンスのボタンを押せ、ライトは参照先のセルの値で点灯する', () => {
    const { factory } = setupOperate();
    fireEvent.click(screen.getByRole('button', { name: 'play' }));
    expect(componentEl(2)).toHaveAttribute('data-lamp', 'on');
    // ウィンドウはルートの領域を描く
    expect(
      componentEl(4).querySelector('[data-console-window-content]')
    ).not.toBeNull();

    fireEvent.pointerDown(screen.getByRole('button', { name: /^#0 ボタン/ }), {
      button: 0,
    });
    fireEvent.pointerDown(screen.getByRole('button', { name: /^#3 ボタン/ }), {
      button: 0,
    });
    const sim = factory.createdSimulators[0];
    expect(sim.interactiveInputCalls).toEqual([
      { path: '', x: 0, y: 0, value: true },
      { path: 'p', x: 1, y: 0, value: true },
    ]);
    expect(screen.getByRole('button', { name: /^#3 ボタン/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('push を tick を挟まずに離すと、次の tick の後に離す', () => {
    vi.useFakeTimers();
    const { factory } = setupOperate();
    fireEvent.click(screen.getByRole('button', { name: 'play' }));
    const push = screen.getByRole('button', { name: /^#1 ボタン/ });
    fireEvent.pointerDown(push, { button: 0 });
    fireEvent.pointerUp(push);
    const sim = factory.createdSimulators[0];
    expect(sim.interactiveInputCalls).toEqual([
      { path: '', x: 0, y: 2, value: true },
    ]);
    act(() => {
      vi.advanceTimersByTime(TICK_INTERVAL_MS);
    });
    expect(sim.interactiveInputCalls).toEqual([
      { path: '', x: 0, y: 2, value: true },
      { path: '', x: 0, y: 2, value: false },
    ]);
  });

  it('編集モードに切り替えるとボタンは押せず、クリックは選択になる', () => {
    const { factory, store } = setupOperate();
    fireEvent.click(screen.getByRole('button', { name: 'play' }));
    fireEvent.click(screen.getByRole('button', { name: '編集' }));
    fireEvent.pointerDown(componentEl(0), { button: 0 });
    expect(factory.createdSimulators[0].interactiveInputCalls).toEqual([]);
    expect(
      document.querySelector('[data-console-selection="0"]')
    ).not.toBeNull();
    expect(store.get(activePanelIdAtom)).not.toBeNull();
  });

  it('cell_color3_light は 3 端子の値の色、ボタンの light はそのライトの表示で光る', () => {
    setupOperate();
    fireEvent.click(screen.getByRole('button', { name: 'play' }));
    expect(componentEl(5)).toHaveAttribute('data-lamp', 'color3-5');
    expect(componentEl(5)).toHaveAccessibleName('#5 ライト: マゼンタ');
    // #1 は push（セルは false）、#6 は同じボタンを指すが light（(2, 0) は true）で光る
    expect(componentEl(1)).toHaveAttribute('data-lamp', 'off');
    expect(componentEl(6)).toHaveAttribute('data-lamp', 'on');
  });

  it('ライトは shape の形で描き、点灯の決め方は形によらない', () => {
    setupOperate();
    expect(lampShapeEl(7).tagName).toBe('rect');
    expect(lampShapeEl(7)).toHaveAttribute('data-console-light-shape', 'rect');
    // shape を省略したライトは円
    expect(lampShapeEl(2).tagName).toBe('circle');
    expect(lampShapeEl(2)).toHaveAttribute(
      'data-console-light-shape',
      'circle'
    );
    // null・未知の値も円（lightShapeOf の既定の形）
    expect(lampShapeEl(8).tagName).toBe('circle');
    expect(lampShapeEl(9).tagName).toBe('circle');
    fireEvent.click(screen.getByRole('button', { name: 'play' }));
    expect(componentEl(7)).toHaveAttribute('data-lamp', 'on');
    expect(componentEl(2)).toHaveAttribute('data-lamp', 'on');
  });

  it('開始した後にコンソールタブを開いても、tick を待たずに値が出る', () => {
    setupOperate(true);
    expect(componentEl(2)).toHaveAttribute('data-lamp', 'on');
  });

  it('押せるボタンだけが、フォーカスリングの要素を持つ', () => {
    // 既定の outline は viewBox の倍率で拡大され、クリックで大きな楕円が出ていた（ConsoleButton のコメント）。
    // jsdom は CSS を描かないので、outline を消す・:focus-visible で出すことは確かめず、要素の構造だけを確かめる
    const focusRing = (index: number) =>
      componentEl(index).querySelector('[data-console-focus-ring]');
    setupOperate();
    expect(focusRing(0)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'play' }));
    expect(focusRing(0)).not.toBeNull();
    expect(focusRing(0)).toHaveAttribute('pointer-events', 'none');
  });

  it('操作モードでは light と window はクリックを受けない（下の部品へ透過する）', () => {
    setupOperate();
    expect(componentEl(2)).toHaveAttribute('pointer-events', 'none');
    expect(componentEl(4)).toHaveAttribute('pointer-events', 'none');
    expect(componentEl(0)).not.toHaveAttribute('pointer-events');
  });

  it('開始後にモジュールを改名すると、コンソールの参照は追従するが、シミュレータにないボタンとして押せない', () => {
    const { store, factory } = setupOperate();
    fireEvent.click(screen.getByRole('button', { name: 'play' }));
    act(() => {
      store.set(
        projectAtom,
        renameModule(store.get(projectAtom), MAIN_CIRCUIT_REF, 0, 'renamed')
      );
    });
    expect(layoutOf(store, 'c')!.components![3]).toMatchObject({
      instance: 'renamed',
    });
    const button = screen.getByRole('button', { name: /^#3 ボタン/ });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button.querySelector('title')!.textContent).toContain(
      PRESS_REASON.stale
    );
    fireEvent.pointerDown(button, { button: 0 });
    expect(factory.createdSimulators[0].interactiveInputCalls).toEqual([]);
  });
});

describe('表示名', () => {
  it('Inspector で表示名を変えると、タブとサイドバーの名前が変わる。空にすると title のキーを消す', () => {
    const store = storeWith({ wires: [] });
    renderApp(store);
    const add = screen.getByRole('button', { name: '+ コンソールを追加' });
    fireEvent.click(add);
    fireEvent.click(add);
    const inspector = screen.getByRole('complementary', { name: 'Inspector' });
    const title = within(inspector).getByLabelText('表示名');
    fireEvent.change(title, { target: { value: '入力パネル' } });
    fireEvent.blur(title);
    expect(layoutOf(store, 'console-2')!.title).toBe('入力パネル');
    const tabs = screen.getByRole('navigation', { name: '開いているタブ' });
    expect(within(tabs).getByText('入力パネル')).toBeDefined();
    expect(
      within(consoleList()).getByRole('button', { name: '入力パネル を削除' })
    ).toBeDefined();

    fireEvent.change(title, { target: { value: '' } });
    fireEvent.blur(title);
    expect(layoutOf(store, 'console-2')).not.toHaveProperty('title');
  });
});

describe('コンソールのウィンドウ', () => {
  it('領域の中の実在するセルを、非アクティブのものも含めて正方形で描き、領域の外のセルは描かない', () => {
    const store = storeWith({
      wires: [
        { s: [0, 0], d: [2, 0], k: 'p' },
        { s: [5, 5], d: [6, 5], k: 'p' },
      ],
      consoles: [
        {
          name: 'w',
          viewport: [16, 9],
          components: [
            {
              type: 'window',
              pos: [0, 0],
              size: [6, 4],
              region: { min: [0, 0], max: [3, 3] },
            },
          ],
        },
      ],
    });
    renderApp(store);
    openConsoleFromSidebar('w');

    const squares = Array.from(
      componentEl(0).querySelectorAll('[data-cell-square]')
    ).map((el) => el.getAttribute('data-cell-square'));
    expect(squares.sort()).toEqual(['0,0', '2,0']);
  });
});
