import React from 'react';
import { renderHook, act } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { useSimulation } from '../../web/hooks/useSimulation';
import type {
  ISimulator,
  ISimulatorFactory,
} from '../../web/services/simulationService';
import type {
  WasmCircuitInput,
  WasmCellState,
  WasmSubCircuitInput,
  WasmTickResult,
} from '../../web/libs/lgcell2-core/lgcell2_core';
import { panelsAtom, activePanelIdAtom } from '../../web/stores/panelAtom';
import { projectAtom } from '../../web/stores/projectAtom';
import {
  MAIN_CIRCUIT_REF,
  type CircuitRef,
  type PanelState,
} from '../../web/types/circuit';

/** テスト用スタブシミュレータ */
class StubSimulator implements ISimulator {
  private _tick = 0;
  private _states: WasmCellState[];
  freed = false;

  constructor(states: WasmCellState[] = []) {
    this._states = states;
  }

  run(ticks: number): WasmTickResult {
    this._tick += ticks;
    return { tick: this._tick, cells: this._states };
  }

  getState(): WasmCellState[] {
    return this._states;
  }

  get currentTick(): number {
    return this._tick;
  }

  free(): void {
    this.freed = true;
  }
}

/** テスト用スタブファクトリ */
class StubSimulatorFactory implements ISimulatorFactory {
  readonly createdSimulators: StubSimulator[] = [];
  readonly createdInputs: WasmCircuitInput[] = [];
  private statesPerInput: Map<string, WasmCellState[]> = new Map();

  private keyOf(input: WasmCircuitInput): string {
    return JSON.stringify({
      wires: input.wires,
      generators: input.generators,
      modules: input.modules,
    });
  }

  withStates(input: WasmCircuitInput, states: WasmCellState[]): this {
    this.statesPerInput.set(this.keyOf(input), states);
    return this;
  }

  create(input: WasmCircuitInput): ISimulator | null {
    this.createdInputs.push(input);
    const states = this.statesPerInput.get(this.keyOf(input)) ?? [];
    const sim = new StubSimulator(states);
    this.createdSimulators.push(sim);
    return sim;
  }
}

const sampleInput: WasmCircuitInput = {
  wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
};

function makePanel(
  id: string,
  circuitRef: CircuitRef = MAIN_CIRCUIT_REF
): PanelState {
  return {
    id,
    circuitRef,
    viewportOffset: { x: 0, y: 0 },
    cellSize: 60,
  };
}

function setupStore(
  panels?: PanelState[],
  project: WasmCircuitInput = sampleInput
) {
  const store = createStore();
  if (panels) {
    store.set(panelsAtom, panels);
    store.set(activePanelIdAtom, panels[0].id);
  }
  store.set(projectAtom, project);
  return store;
}

function makeProjectWithSub(
  mainInput: WasmCircuitInput,
  subId: string,
  subInput: WasmCircuitInput
): WasmCircuitInput {
  const sub: WasmSubCircuitInput = {
    wires: subInput.wires,
    sub_input: [],
    sub_output: [],
    modules: subInput.modules,
  };
  return {
    wires: mainInput.wires,
    generators: mainInput.generators,
    modules: mainInput.modules,
    sub_circuits: new Map([[subId, sub]]),
  };
}

function createWrapper(store: ReturnType<typeof createStore>) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <Provider store={store}>{children}</Provider>;
  };
}

describe('useSimulation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('初期状態は stopped, tick=0', () => {
    const factory = new StubSimulatorFactory();
    const store = setupStore([makePanel('p1')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    expect(result.current.status).toBe('stopped');
    expect(result.current.currentTick).toBe(0);
  });

  it('start() を呼ぶと status が running になる', () => {
    const factory = new StubSimulatorFactory();
    const store = setupStore([makePanel('p1')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    act(() => {
      result.current.start();
    });

    expect(result.current.status).toBe('running');
  });

  it('start() で全パネルのシミュレータが生成される', () => {
    const factory = new StubSimulatorFactory();
    const store = setupStore([makePanel('p1'), makePanel('p2')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    act(() => {
      result.current.start();
    });

    expect(factory.createdSimulators).toHaveLength(2);
  });

  it('start() 後に 200ms 経過すると tick が進む', () => {
    const factory = new StubSimulatorFactory();
    const store = setupStore([makePanel('p1')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    act(() => {
      result.current.start();
    });

    act(() => {
      jest.advanceTimersByTime(200);
    });

    expect(result.current.currentTick).toBe(1);
  });

  it('start() 後に 600ms 経過すると tick が 3 になる', () => {
    const factory = new StubSimulatorFactory();
    const store = setupStore([makePanel('p1')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    act(() => {
      result.current.start();
    });

    act(() => {
      jest.advanceTimersByTime(600);
    });

    expect(result.current.currentTick).toBe(3);
  });

  it('pause() を呼ぶと status が paused になりタイマーが止まる', () => {
    const factory = new StubSimulatorFactory();
    const store = setupStore([makePanel('p1')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    act(() => {
      result.current.start();
    });
    act(() => {
      jest.advanceTimersByTime(200);
    });
    act(() => {
      result.current.pause();
    });

    const tickAfterPause = result.current.currentTick;

    act(() => {
      jest.advanceTimersByTime(400);
    });

    expect(result.current.status).toBe('paused');
    expect(result.current.currentTick).toBe(tickAfterPause);
  });

  it('pause() 後に start() で再開できる', () => {
    const factory = new StubSimulatorFactory();
    const store = setupStore([makePanel('p1')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    act(() => {
      result.current.start();
    });
    act(() => {
      jest.advanceTimersByTime(200);
    });
    act(() => {
      result.current.pause();
    });
    act(() => {
      result.current.start();
    });
    act(() => {
      jest.advanceTimersByTime(200);
    });

    expect(result.current.status).toBe('running');
    expect(result.current.currentTick).toBe(2);
  });

  it('reset() を呼ぶと status が stopped になり tick が 0 に戻る', () => {
    const factory = new StubSimulatorFactory();
    const store = setupStore([makePanel('p1')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    act(() => {
      result.current.start();
    });
    act(() => {
      jest.advanceTimersByTime(400);
    });
    act(() => {
      result.current.reset();
    });

    expect(result.current.status).toBe('stopped');
    expect(result.current.currentTick).toBe(0);
  });

  it('reset() 後にタイマーが止まる', () => {
    const factory = new StubSimulatorFactory();
    const store = setupStore([makePanel('p1')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    act(() => {
      result.current.start();
    });
    act(() => {
      result.current.reset();
    });
    act(() => {
      jest.advanceTimersByTime(400);
    });

    expect(result.current.currentTick).toBe(0);
  });

  it('pause() 後の start() ではシミュレータが再生成されない', () => {
    const factory = new StubSimulatorFactory();
    const store = setupStore([makePanel('p1')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    act(() => {
      result.current.start();
    });
    act(() => {
      jest.advanceTimersByTime(200);
    });
    act(() => {
      result.current.pause();
    });

    const countBeforeResume = factory.createdSimulators.length;

    act(() => {
      result.current.start();
    }); // resume

    expect(factory.createdSimulators).toHaveLength(countBeforeResume);
    expect(result.current.status).toBe('running');
  });

  describe('マルチパネルシミュレーション', () => {
    it('複数パネルの同時シミュレーション: 各パネルの getCellStates で独立した結果を検証', () => {
      const input1: WasmCircuitInput = {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      };
      const input2: WasmCircuitInput = {
        wires: [{ src: [2, 2], dst: [3, 3], kind: 'negative' }],
      };

      const states1: WasmCellState[] = [{ x: 0, y: 0, value: true }];
      const states2: WasmCellState[] = [{ x: 2, y: 2, value: false }];

      const factory = new StubSimulatorFactory();
      factory.withStates(input1, states1).withStates(input2, states2);
      const subId = 'sub1';
      const project = makeProjectWithSub(input1, subId, input2);

      const store = setupStore(
        [
          makePanel('p1', MAIN_CIRCUIT_REF),
          makePanel('p2', { main: false, id: subId }),
        ],
        project
      );
      const { result } = renderHook(() => useSimulation(factory), {
        wrapper: createWrapper(store),
      });

      act(() => {
        result.current.start();
      });

      // start 直後に各パネルの初期状態が取得できる
      const cs1 = result.current.getCellStates('p1');
      const cs2 = result.current.getCellStates('p2');
      expect(cs1.get('0,0')).toBe(true);
      expect(cs2.get('2,2')).toBe(false);
    });

    it('getCellStates に存在しないパネル ID を渡すと空の CellStateMap を返す', () => {
      const factory = new StubSimulatorFactory();
      const store = setupStore([makePanel('p1')]);
      const { result } = renderHook(() => useSimulation(factory), {
        wrapper: createWrapper(store),
      });

      act(() => {
        result.current.start();
      });

      const cs = result.current.getCellStates('nonexistent');
      expect(cs.size).toBe(0);
    });

    it('パネルごとに異なる回路でシミュレータが生成される', () => {
      const input1: WasmCircuitInput = {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      };
      const input2: WasmCircuitInput = {
        wires: [{ src: [5, 5], dst: [6, 5], kind: 'negative' }],
      };

      const factory = new StubSimulatorFactory();
      const subId = 'sub1';
      const project = makeProjectWithSub(input1, subId, input2);
      const store = setupStore(
        [
          makePanel('p1', MAIN_CIRCUIT_REF),
          makePanel('p2', { main: false, id: subId }),
        ],
        project
      );
      const { result } = renderHook(() => useSimulation(factory), {
        wrapper: createWrapper(store),
      });

      act(() => {
        result.current.start();
      });

      expect(factory.createdInputs).toHaveLength(2);
      expect(factory.createdInputs[0]).toMatchObject({ wires: input1.wires });
      expect(factory.createdInputs[1]).toMatchObject({ wires: input2.wires });
    });

    it('Main とサブ回路参照で入力解決が切り替わる', () => {
      const inputMain: WasmCircuitInput = {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
        generators: [{ target: [0, 0], pattern: '1010', loop: true }],
      };
      const inputSub: WasmCircuitInput = {
        wires: [{ src: [9, 9], dst: [10, 9], kind: 'negative' }],
      };
      const subId = 'sub2';
      const project = makeProjectWithSub(inputMain, subId, inputSub);
      const factory = new StubSimulatorFactory();
      const store = setupStore(
        [
          makePanel('p1', MAIN_CIRCUIT_REF),
          makePanel('p2', { main: false, id: subId }),
        ],
        project
      );

      const { result } = renderHook(() => useSimulation(factory), {
        wrapper: createWrapper(store),
      });

      act(() => {
        result.current.start();
      });

      expect(factory.createdInputs[0]).toMatchObject({
        wires: inputMain.wires,
        generators: inputMain.generators,
      });
      expect(factory.createdInputs[1]).toEqual({ wires: inputSub.wires });
    });
  });

  describe('シミュレータ生成失敗', () => {
    /** create() が null を返すファクトリ */
    class FailingSimulatorFactory implements ISimulatorFactory {
      readonly createdInputs: WasmCircuitInput[] = [];
      create(input: WasmCircuitInput): ISimulator | null {
        this.createdInputs.push(input);
        return null;
      }
    }

    it('create() が null を返すパネルはスキップし、他のパネルは正常に動作する', () => {
      const input1: WasmCircuitInput = {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      };
      const input2: WasmCircuitInput = {
        wires: [{ src: [2, 2], dst: [3, 3], kind: 'negative' }],
      };

      const states1: WasmCellState[] = [{ x: 0, y: 0, value: true }];

      /** 最初のパネルだけ成功し、2番目は null を返すファクトリ */
      class PartialFailFactory implements ISimulatorFactory {
        readonly created: StubSimulator[] = [];
        private callCount = 0;
        create(input: WasmCircuitInput): ISimulator | null {
          this.callCount++;
          if (this.callCount === 1) {
            const sim = new StubSimulator(states1);
            this.created.push(sim);
            return sim;
          }
          return null;
        }
      }

      const factory = new PartialFailFactory();
      const subId = 'sub1';
      const project = makeProjectWithSub(input1, subId, input2);
      const store = setupStore(
        [
          makePanel('p1', MAIN_CIRCUIT_REF),
          makePanel('p2', { main: false, id: subId }),
        ],
        project
      );

      const { result } = renderHook(() => useSimulation(factory), {
        wrapper: createWrapper(store),
      });

      act(() => {
        result.current.start();
      });

      // 成功パネルの状態は取得できる
      const cs1 = result.current.getCellStates('p1');
      expect(cs1.get('0,0')).toBe(true);

      // 失敗パネルは空
      const cs2 = result.current.getCellStates('p2');
      expect(cs2.size).toBe(0);

      expect(result.current.status).toBe('running');
    });

    it('全パネルで create() が null を返しても start は正常に完了する', () => {
      const factory = new FailingSimulatorFactory();
      const store = setupStore([makePanel('p1'), makePanel('p2')]);
      const { result } = renderHook(() => useSimulation(factory), {
        wrapper: createWrapper(store),
      });

      act(() => {
        result.current.start();
      });

      expect(result.current.status).toBe('running');
      expect(factory.createdInputs).toHaveLength(2);

      // tick を進めてもクラッシュしない
      act(() => {
        jest.advanceTimersByTime(200);
      });
      expect(result.current.currentTick).toBe(0);
    });
  });
});
