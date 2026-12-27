import React from 'react';
import { renderHook, act } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { CircuitJson, WasmCellState } from 'lgcell2-core';
import { useSimulation } from '../../../web/hooks/useSimulation';
import { panelsAtom, activePanelIdAtom } from '../../../web/stores/panelAtom';
import { projectAtom } from '../../../web/stores/projectAtom';
import {
  MAIN_CIRCUIT_REF,
  type CircuitRef,
  type PanelState,
  buttonKey,
} from '../../../web/types/circuit';
import { SimulatorFactoryStub } from '../fixtures/simulator-stub';
import { manualClock, type ManualClock } from '../fixtures/manual-clock';

const sampleInput: CircuitJson = {
  wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
};

/** Main が inv（in (0,0) → out (3,0)）を inv0 として置く */
const withModule: CircuitJson = {
  wires: [{ s: [0, 0], d: [2, 0], k: 'p' }],
  modules: [{ name: 'inv0', def: 'inv', in: [[2, 0]], out: [[3, 0]] }],
  defs: {
    inv: {
      wires: [{ s: [0, 0], d: [3, 0], k: 'n' }],
      in: [[0, 0]],
      out: [[3, 0]],
    },
  },
};

function makePanel(
  id: string,
  circuitRef: CircuitRef = MAIN_CIRCUIT_REF,
  instancePath: string[] | null = null
): PanelState {
  return {
    kind: 'circuit',
    id,
    circuitRef,
    instancePath,
    viewportOffset: { x: 0, y: 0 },
    cellSize: 60,
  };
}

function setupStore(panels: PanelState[], project: CircuitJson = sampleInput) {
  const store = createStore();
  store.set(panelsAtom, panels);
  store.set(activePanelIdAtom, panels[0]?.id ?? null);
  store.set(projectAtom, project);
  return store;
}

function renderSimulation(
  factory: SimulatorFactoryStub,
  store: ReturnType<typeof createStore>,
  clock: ManualClock = manualClock()
) {
  return renderHook(() => useSimulation(factory, clock), {
    wrapper: ({ children }: React.PropsWithChildren) => (
      <Provider store={store}>{children}</Provider>
    ),
  });
}

describe('useSimulation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('タブの数によらず、Main 回路のシミュレータを 1 つ作る（Main タブがなくても動く）', () => {
    const factory = new SimulatorFactoryStub();
    const { result } = renderSimulation(factory, setupStore([], withModule));

    act(() => {
      expect(result.current.start()).toBeNull();
    });

    expect(result.current.status).toBe('running');
    expect(factory.createdSimulators).toHaveLength(1);
    // 定義（defs）を含めて渡す（定義が無いと core が生成に失敗する）
    expect(factory.createdInputs).toEqual([withModule]);
  });

  it('200ms ごとに tick が進み、pause で止まり、start で再開する（再生成しない）', () => {
    const factory = new SimulatorFactoryStub();
    const { result } = renderSimulation(factory, setupStore([makePanel('p1')]));

    act(() => {
      result.current.start();
    });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(result.current.currentTick).toBe(3);

    act(() => {
      result.current.pause();
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(result.current.status).toBe('paused');
    expect(result.current.currentTick).toBe(3);

    act(() => {
      result.current.start();
    });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current.currentTick).toBe(4);
    expect(factory.createdSimulators).toHaveLength(1);
  });

  describe('経過時間（clock）', () => {
    /** 時刻を ms 進めてから、1 tick 分のタイマーを進める */
    function tickAfter(clock: ManualClock, ms: number): void {
      clock.advance(ms);
      act(() => {
        vi.advanceTimersByTime(200);
      });
    }

    it('tick の前に、前の tick からの時刻の差分で advanceTime を呼ぶ', () => {
      const factory = new SimulatorFactoryStub();
      const clock = manualClock(1000);
      const { result } = renderSimulation(
        factory,
        setupStore([makePanel('p1')]),
        clock
      );

      act(() => {
        result.current.start();
      });
      const sim = factory.createdSimulators[0];
      expect(sim.advancedTimes).toEqual([]);

      tickAfter(clock, 210);
      tickAfter(clock, 190);
      expect(sim.advancedTimes).toEqual([210, 190]);
      expect(result.current.currentTick).toBe(2);
    });

    it('時刻が戻ったら 0 を渡す（負の値は core の例外になる）', () => {
      const factory = new SimulatorFactoryStub();
      const clock = manualClock(1000);
      const { result } = renderSimulation(
        factory,
        setupStore([makePanel('p1')]),
        clock
      );

      act(() => {
        result.current.start();
      });
      tickAfter(clock, -50);
      expect(factory.createdSimulators[0].advancedTimes).toEqual([0]);
    });

    it('一時停止中の時間は渡さず、再開時に起点を取り直す', () => {
      const factory = new SimulatorFactoryStub();
      const clock = manualClock();
      const { result } = renderSimulation(
        factory,
        setupStore([makePanel('p1')]),
        clock
      );

      act(() => {
        result.current.start();
      });
      tickAfter(clock, 200);
      act(() => {
        result.current.pause();
      });
      clock.advance(5000);
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      act(() => {
        result.current.start();
      });
      tickAfter(clock, 200);

      expect(factory.createdSimulators[0].advancedTimes).toEqual([200, 200]);
    });

    it('止めて開始し直すと、新しいシミュレータの差分の起点を開始時に取り直す', () => {
      const factory = new SimulatorFactoryStub();
      const clock = manualClock();
      const { result } = renderSimulation(
        factory,
        setupStore([makePanel('p1')]),
        clock
      );

      act(() => {
        result.current.start();
      });
      tickAfter(clock, 200);
      act(() => {
        result.current.stop();
      });
      clock.advance(3000);
      act(() => {
        result.current.start();
      });
      tickAfter(clock, 150);

      expect(factory.createdSimulators).toHaveLength(2);
      expect(factory.createdSimulators[0].advancedTimes).toEqual([200]);
      expect(factory.createdSimulators[1].advancedTimes).toEqual([150]);
    });
  });

  it('stop で stopped・tick 0 に戻り、シミュレータを解放してタイマーを止める', () => {
    const factory = new SimulatorFactoryStub();
    const { result } = renderSimulation(factory, setupStore([makePanel('p1')]));

    act(() => {
      result.current.start();
    });
    act(() => {
      result.current.stop();
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });

    expect(result.current.status).toBe('stopped');
    expect(result.current.currentTick).toBe(0);
    expect(factory.createdSimulators[0].freed).toBe(true);
  });

  it('Main タブには Main のセルの値、定義の編集タブには値を出さない', () => {
    const states: WasmCellState[] = [{ x: 0, y: 0, value: true }];
    const factory = new SimulatorFactoryStub().withStates(withModule, states);
    const store = setupStore(
      [makePanel('main'), makePanel('def', { main: false, id: 'inv' })],
      withModule
    );
    const { result } = renderSimulation(factory, store);

    act(() => {
      result.current.start();
    });

    expect(result.current.getCellStates('main').get('0,0')).toBe(true);
    expect(result.current.getCellStates('def').size).toBe(0);
    expect(result.current.getCellStates('nonexistent').size).toBe(0);
  });

  it('インスタンスタブの値は、定義の本体のセルごとに getInstanceCell から求める', () => {
    const factory = new SimulatorFactoryStub().withInstanceCells({
      inv0: { '0,0': true, '3,0': false },
    });
    const store = setupStore(
      [makePanel('inst', { main: false, id: 'inv' }, ['inv0'])],
      withModule
    );
    const { result } = renderSimulation(factory, store);

    act(() => {
      result.current.start();
    });

    const cells = result.current.getCellStates('inst');
    expect(cells.get('0,0')).toBe(true);
    expect(cells.get('3,0')).toBe(false);
    expect(result.current.getInstanceError('inst')).toBeNull();
  });

  it('インスタンスタブで、定義の cell_color3_light の G・B の端子の値も getInstanceCell で読む（target しか読まなかったバグの再現）', () => {
    const project: CircuitJson = {
      ...withModule,
      defs: {
        inv: {
          ...withModule.defs!.inv,
          // 端子 (1, 1)・(2, 1)・(1, 2)
          components: [{ type: 'cell_color3_light', target: [1, 1] }],
        },
      },
    };
    const factory = new SimulatorFactoryStub().withInstanceCells({
      inv0: { '1,1': true, '2,1': false, '1,2': true },
    });
    const store = setupStore(
      [makePanel('inst', { main: false, id: 'inv' }, ['inv0'])],
      project
    );
    const { result } = renderSimulation(factory, store);

    act(() => {
      result.current.start();
    });

    const cells = result.current.getCellStates('inst');
    expect(cells.get('1,1')).toBe(true);
    expect(cells.get('2,1')).toBe(false);
    expect(cells.get('1,2')).toBe(true);
  });

  it('開始後に追加したインスタンスのタブは値を空にし、stale を返す', () => {
    // シミュレータは inv0 を知らない（instanceCells にない → unknown-instance）
    const factory = new SimulatorFactoryStub();
    const store = setupStore([makePanel('main')], withModule);
    const { result } = renderSimulation(factory, store);

    act(() => {
      result.current.start();
    });
    act(() => {
      store.set(panelsAtom, [
        makePanel('main'),
        makePanel('inst', { main: false, id: 'inv' }, ['inv0']),
      ]);
    });

    expect(result.current.getCellStates('inst').size).toBe(0);
    expect(result.current.getInstanceError('inst')).toBe('stale');
  });

  it('project で解決できないインスタンスのタブは値を空にする（stale にはしない）', () => {
    const factory = new SimulatorFactoryStub();
    const store = setupStore(
      [makePanel('inst', { main: false, id: 'inv' }, ['none'])],
      withModule
    );
    const { result } = renderSimulation(factory, store);

    act(() => {
      result.current.start();
    });

    expect(result.current.getCellStates('inst').size).toBe(0);
    expect(result.current.getInstanceError('inst')).toBeNull();
  });

  it('タブを閉じても実行を続ける（シミュレータを解放しない）', () => {
    const factory = new SimulatorFactoryStub();
    const store = setupStore([makePanel('p1')]);
    const { result } = renderSimulation(factory, store);

    act(() => {
      result.current.start();
    });
    act(() => {
      store.set(panelsAtom, []);
    });
    act(() => {
      vi.advanceTimersByTime(200);
    });

    expect(result.current.status).toBe('running');
    expect(result.current.currentTick).toBe(1);
    expect(factory.createdSimulators[0].freed).toBe(false);
  });

  it('create が失敗したら開始せず、理由を返す', () => {
    const error = {
      code: 'self-loop',
      message: 'self-loop',
      subCircuitPath: [],
      pos: { x: 0, y: 0 },
    };
    const factory = new SimulatorFactoryStub().failWith(error);
    const { result } = renderSimulation(factory, setupStore([makePanel('p1')]));

    let returned: unknown;
    act(() => {
      returned = result.current.start();
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });

    expect(returned).toEqual(error);
    expect(result.current.status).toBe('stopped');
    expect(result.current.currentTick).toBe(0);
  });

  describe('一時停止中の編集（project の変更でも値を求め直す）', () => {
    function pausedWithInstanceTab() {
      const factory = new SimulatorFactoryStub().withInstanceCells({
        inv0: { '0,0': true, '3,0': false },
      });
      const store = setupStore(
        [makePanel('inst', { main: false, id: 'inv' }, ['inv0'])],
        withModule
      );
      const view = renderSimulation(factory, store);
      act(() => {
        view.result.current.start();
      });
      act(() => view.result.current.pause());
      return { ...view, store };
    }

    it('改名（project を先に、パスを後に書く）で stale になる', () => {
      const { result, store } = pausedWithInstanceTab();
      act(() => {
        store.set(projectAtom, {
          ...withModule,
          modules: [{ ...withModule.modules![0], name: 'b0' }],
        });
        store.set(panelsAtom, [
          makePanel('inst', { main: false, id: 'inv' }, ['b0']),
        ]);
      });
      expect(result.current.getCellStates('inst').size).toBe(0);
      expect(result.current.getInstanceError('inst')).toBe('stale');
    });

    it('モジュールの削除で値を空にする（古い値を残さない）', () => {
      const { result, store } = pausedWithInstanceTab();
      expect(result.current.getCellStates('inst').size).toBe(2);
      act(() => {
        store.set(projectAtom, { ...withModule, modules: [] });
      });
      expect(result.current.getCellStates('inst').size).toBe(0);
    });

    it('パスが別の定義を指すようになったインスタンスタブは値を空にする', () => {
      const { result, store } = pausedWithInstanceTab();
      act(() => {
        store.set(projectAtom, {
          ...withModule,
          modules: [{ ...withModule.modules![0], def: 'other' }],
          defs: { ...withModule.defs, other: withModule.defs!.inv },
        });
      });
      expect(result.current.getCellStates('inst').size).toBe(0);
    });
  });

  describe('ボタンの操作', () => {
    /** (0,0) toggle、(1,0) pulse、(2,0) push */
    const withButtons: CircuitJson = {
      wires: [],
      components: [
        { type: 'toggle_btn', target: [0, 0] },
        { type: 'pulse_btn', target: [1, 0] },
        { type: 'push_btn', target: [2, 0] },
      ],
    };

    function startWithButtons() {
      const factory = new SimulatorFactoryStub();
      const view = renderSimulation(
        factory,
        setupStore([makePanel('p1')], withButtons)
      );
      act(() => {
        view.result.current.start();
      });
      return { ...view, sim: factory.createdSimulators[0] };
    }

    const tick = () =>
      act(() => {
        vi.advanceTimersByTime(200);
      });

    it('start の後はシミュレータのボタンを持ち、stop の後は空になる', () => {
      const { result } = startWithButtons();
      expect([...result.current.buttonStates.entries()]).toEqual([
        ['|0,0', { kind: 'toggle_btn', value: false }],
        ['|1,0', { kind: 'pulse_btn', value: false }],
        ['|2,0', { kind: 'push_btn', value: false }],
      ]);
      act(() => result.current.stop());
      expect(result.current.buttonStates.size).toBe(0);
    });

    it('インスタンスの中のボタン: 同じ座標でもインスタンスごとに区別し、push の離す予約もインスタンスで行う', () => {
      const factory = new SimulatorFactoryStub().withInstanceButtons([
        { instance: 'p', x: 1, y: 0, kind: 'toggle_btn', value: false },
        { instance: 'q', x: 1, y: 0, kind: 'push_btn', value: false },
      ]);
      const { result } = renderSimulation(
        factory,
        setupStore([makePanel('p1')], withButtons)
      );
      act(() => {
        result.current.start();
      });
      const sim = factory.createdSimulators[0];
      act(() =>
        result.current.pressButton({ instance: 'p', pos: { x: 1, y: 0 } })
      );
      act(() =>
        result.current.pressButton({ instance: 'q', pos: { x: 1, y: 0 } })
      );
      act(() =>
        result.current.releaseButton({ instance: 'q', pos: { x: 1, y: 0 } })
      );
      expect(sim.interactiveInputCalls).toEqual([
        { path: 'p', x: 1, y: 0, value: true },
        { path: 'q', x: 1, y: 0, value: true },
      ]);
      expect(result.current.buttonStates.get(buttonKey('p', 1, 0))).toEqual({
        kind: 'toggle_btn',
        value: true,
      });
      // ルートの (1, 0)（pulse）は変わらない
      expect(result.current.buttonStates.get(buttonKey('', 1, 0))?.value).toBe(
        false
      );
      tick();
      expect(sim.interactiveInputCalls.at(-1)).toEqual({
        path: 'q',
        x: 1,
        y: 0,
        value: false,
      });
      // シミュレータにないインスタンスのボタンは何もしない
      act(() =>
        result.current.pressButton({ instance: 'zz', pos: { x: 1, y: 0 } })
      );
      expect(sim.interactiveInputCalls).toHaveLength(3);
    });

    it('toggle: 2 回押すと true → false の順に設定する', () => {
      const { result, sim } = startWithButtons();
      act(() =>
        result.current.pressButton({ instance: '', pos: { x: 0, y: 0 } })
      );
      act(() =>
        result.current.pressButton({ instance: '', pos: { x: 0, y: 0 } })
      );
      expect(sim.interactiveInputCalls.map((c) => c.value)).toEqual([
        true,
        false,
      ]);
    });

    it('pulse: 押すと true を設定し、1 tick の後に戻った値（false）を表示に反映する', () => {
      const { result, sim } = startWithButtons();
      act(() =>
        result.current.pressButton({ instance: '', pos: { x: 1, y: 0 } })
      );
      expect(sim.interactiveInputCalls).toEqual([
        { path: '', x: 1, y: 0, value: true },
      ]);
      expect(result.current.buttonStates.get(buttonKey('', 1, 0))?.value).toBe(
        true
      );
      tick();
      expect(result.current.buttonStates.get(buttonKey('', 1, 0))?.value).toBe(
        false
      );
    });

    it('push: tick を挟まずに離すと、false は次の tick の後に設定する', () => {
      const { result, sim } = startWithButtons();
      act(() =>
        result.current.pressButton({ instance: '', pos: { x: 2, y: 0 } })
      );
      act(() =>
        result.current.releaseButton({ instance: '', pos: { x: 2, y: 0 } })
      );
      expect(sim.interactiveInputCalls.map((c) => c.value)).toEqual([true]);
      tick();
      expect(sim.interactiveInputCalls.map((c) => c.value)).toEqual([
        true,
        false,
      ]);
    });

    it('push: 押して 1 tick 進めてから離すと、すぐに false を設定する。2 回離しても 1 回だけ', () => {
      const { result, sim } = startWithButtons();
      act(() =>
        result.current.pressButton({ instance: '', pos: { x: 2, y: 0 } })
      );
      tick();
      act(() =>
        result.current.releaseButton({ instance: '', pos: { x: 2, y: 0 } })
      );
      act(() =>
        result.current.releaseButton({ instance: '', pos: { x: 2, y: 0 } })
      );
      expect(sim.interactiveInputCalls.map((c) => c.value)).toEqual([
        true,
        false,
      ]);
    });

    it('push: 押す → 離す → 押すを tick を挟まずに行うと、次の tick の後も false にしない', () => {
      const { result, sim } = startWithButtons();
      act(() =>
        result.current.pressButton({ instance: '', pos: { x: 2, y: 0 } })
      );
      act(() =>
        result.current.releaseButton({ instance: '', pos: { x: 2, y: 0 } })
      );
      act(() =>
        result.current.pressButton({ instance: '', pos: { x: 2, y: 0 } })
      );
      tick();
      expect(sim.interactiveInputCalls.map((c) => c.value)).toEqual([
        true,
        true,
      ]);
    });

    it('停止中や、シミュレータが持たない位置を押しても setInteractiveInput を呼ばない', () => {
      const factory = new SimulatorFactoryStub();
      const { result } = renderSimulation(
        factory,
        setupStore([makePanel('p1')], withButtons)
      );
      act(() =>
        result.current.pressButton({ instance: '', pos: { x: 0, y: 0 } })
      );
      act(() => {
        result.current.start();
      });
      act(() =>
        result.current.pressButton({ instance: '', pos: { x: 9, y: 9 } })
      );
      expect(factory.createdSimulators[0].interactiveInputCalls).toEqual([]);
    });
  });
});
