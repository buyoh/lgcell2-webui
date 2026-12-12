import React from 'react';
import { renderHook, act } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useSimulation } from '../../../web/hooks/useSimulation';
import type {
  ISimulator,
  ISimulatorFactory,
} from '../../../web/services/simulationService';
import type {
  CircuitJson,
  DefJson,
  WasmCellState,
  WasmTickResult,
} from '../../../web/libs/lgcell2-core/lgcell2_core';
import { panelsAtom, activePanelIdAtom } from '../../../web/stores/panelAtom';
import { projectAtom } from '../../../web/stores/projectAtom';
import {
  MAIN_CIRCUIT_REF,
  type CircuitRef,
  type PanelState,
} from '../../../web/types/circuit';

/** テスト用スタブシミュレータ */
class StubSimulator implements ISimulator {
  private _tick = 0n;
  private _states: WasmCellState[];
  freed = false;

  constructor(states: WasmCellState[] = []) {
    this._states = states;
  }

  run(ticks: bigint): WasmTickResult {
    this._tick += ticks;
    return { tick: this._tick, cells: this._states };
  }

  getState(): WasmCellState[] {
    return this._states;
  }

  get currentTick(): bigint {
    return this._tick;
  }

  free(): void {
    this.freed = true;
  }
}

/** テスト用スタブファクトリ */
class StubSimulatorFactory implements ISimulatorFactory {
  readonly createdSimulators: StubSimulator[] = [];
  readonly createdInputs: CircuitJson[] = [];
  private statesPerInput: Map<string, WasmCellState[]> = new Map();

  private keyOf(input: CircuitJson): string {
    return JSON.stringify({
      wires: input.wires,
      components: input.components,
      modules: input.modules,
    });
  }

  withStates(input: CircuitJson, states: WasmCellState[]): this {
    this.statesPerInput.set(this.keyOf(input), states);
    return this;
  }

  create(input: CircuitJson): ISimulator | null {
    this.createdInputs.push(input);
    const states = this.statesPerInput.get(this.keyOf(input)) ?? [];
    const sim = new StubSimulator(states);
    this.createdSimulators.push(sim);
    return sim;
  }
}

const sampleInput: CircuitJson = {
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

function setupStore(panels?: PanelState[], project: CircuitJson = sampleInput) {
  const store = createStore();
  if (panels) {
    store.set(panelsAtom, panels);
    store.set(activePanelIdAtom, panels[0].id);
  }
  store.set(projectAtom, project);
  return store;
}

function makeProjectWithSub(
  mainInput: CircuitJson,
  subId: string,
  subInput: CircuitJson
): CircuitJson {
  const sub: DefJson = {
    wires: subInput.wires,
    in: [],
    out: [],
    modules: subInput.modules,
  };
  return {
    wires: mainInput.wires,
    components: mainInput.components,
    modules: mainInput.modules,
    defs: { [subId]: sub },
  };
}

function createWrapper(store: ReturnType<typeof createStore>) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <Provider store={store}>{children}</Provider>;
  };
}

describe('useSimulation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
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
      vi.advanceTimersByTime(200);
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
      vi.advanceTimersByTime(600);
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
      vi.advanceTimersByTime(200);
    });
    act(() => {
      result.current.pause();
    });

    const tickAfterPause = result.current.currentTick;

    act(() => {
      vi.advanceTimersByTime(400);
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
      vi.advanceTimersByTime(200);
    });
    act(() => {
      result.current.pause();
    });
    act(() => {
      result.current.start();
    });
    act(() => {
      vi.advanceTimersByTime(200);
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
      vi.advanceTimersByTime(400);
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
      vi.advanceTimersByTime(400);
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
      vi.advanceTimersByTime(200);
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
    it('複数パネルの同時シミュレーション: サブ回路パネルはスキップされる', () => {
      const input1: CircuitJson = {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      };
      const input2: CircuitJson = {
        wires: [{ src: [2, 2], dst: [3, 3], kind: 'negative' }],
      };

      const states1: WasmCellState[] = [{ x: 0, y: 0, value: true }];

      const factory = new StubSimulatorFactory();
      factory.withStates(input1, states1);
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

      // Main パネルのみシミュレーション対象
      const cs1 = result.current.getCellStates('p1');
      expect(cs1.get('0,0')).toBe(true);
      // サブ回路パネルは空
      const cs2 = result.current.getCellStates('p2');
      expect(cs2.size).toBe(0);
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

    it('パネルごとに異なる回路でもサブ回路パネルはスキップされる', () => {
      const input1: CircuitJson = {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      };
      const input2: CircuitJson = {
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

      // Main パネルのみシミュレータが生成される
      expect(factory.createdInputs).toHaveLength(1);
      expect(factory.createdInputs[0]).toMatchObject({ wires: input1.wires });
    });

    it('Main とサブ回路参照で Main のみシミュレータが生成される', () => {
      const inputMain: CircuitJson = {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
        components: [
          { type: 'generator', target: [0, 0], pattern: '1010', loop: true },
        ],
      };
      const inputSub: CircuitJson = {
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

      // Main のみ
      expect(factory.createdInputs).toHaveLength(1);
      expect(factory.createdInputs[0]).toMatchObject({
        wires: inputMain.wires,
        components: inputMain.components,
      });
    });

    it('モジュールを含む Main 回路は、定義（defs）を含めてシミュレータを生成する（定義が無いと core が生成に失敗していた）', () => {
      const project: CircuitJson = {
        wires: [{ src: [0, 0], dst: [2, 0], kind: 'positive' }],
        modules: [{ def: 'inv', in: [[2, 0]], out: [[3, 0]] }],
        defs: {
          inv: {
            wires: [{ src: [0, 0], dst: [1, 0], kind: 'negative' }],
            in: [[0, 0]],
            out: [[1, 0]],
          },
        },
      };
      const factory = new StubSimulatorFactory();
      const store = setupStore([makePanel('p1', MAIN_CIRCUIT_REF)], project);
      const { result } = renderHook(() => useSimulation(factory), {
        wrapper: createWrapper(store),
      });

      act(() => {
        result.current.start();
      });

      expect(factory.createdInputs).toEqual([project]);
    });
  });

  describe('シミュレータ生成失敗', () => {
    /** create() が null を返すファクトリ */
    class FailingSimulatorFactory implements ISimulatorFactory {
      readonly createdInputs: CircuitJson[] = [];
      create(input: CircuitJson): ISimulator | null {
        this.createdInputs.push(input);
        return null;
      }
    }

    it('create() が null を返すパネルはスキップし、他のパネルは正常に動作する', () => {
      const input1: CircuitJson = {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      };
      const input2: CircuitJson = {
        wires: [{ src: [2, 2], dst: [3, 3], kind: 'negative' }],
      };

      const states1: WasmCellState[] = [{ x: 0, y: 0, value: true }];

      /** 最初のパネルだけ成功し、2番目は null を返すファクトリ */
      class PartialFailFactory implements ISimulatorFactory {
        readonly created: StubSimulator[] = [];
        private callCount = 0;
        create(_input: CircuitJson): ISimulator | null {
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
        vi.advanceTimersByTime(200);
      });
      expect(result.current.currentTick).toBe(0);
    });
  });
});
