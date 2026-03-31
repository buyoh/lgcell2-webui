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
  WasmTickResult,
} from '../../web/libs/lgcell2-core/lgcell2_core';
import { panelsAtom, activePanelIdAtom } from '../../web/stores/panelAtom';
import type { PanelState } from '../../web/types/circuit';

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
  private statesPerInput: Map<WasmCircuitInput, WasmCellState[]> = new Map();

  withStates(input: WasmCircuitInput, states: WasmCellState[]): this {
    this.statesPerInput.set(input, states);
    return this;
  }

  create(input: WasmCircuitInput): ISimulator {
    this.createdInputs.push(input);
    const states = this.statesPerInput.get(input) ?? [];
    const sim = new StubSimulator(states);
    this.createdSimulators.push(sim);
    return sim;
  }
}

const sampleInput: WasmCircuitInput = {
  wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
};

function makePanel(id: string, title: string, circuitInput: WasmCircuitInput = sampleInput): PanelState {
  return {
    id,
    title,
    circuitInput,
    viewportOffset: { x: 0, y: 0 },
    cellSize: 60,
  };
}

function setupStore(panels?: PanelState[]) {
  const store = createStore();
  if (panels) {
    store.set(panelsAtom, panels);
    store.set(activePanelIdAtom, panels[0].id);
  }
  return store;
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
    const store = setupStore([makePanel('p1', 'Circuit 1')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    expect(result.current.status).toBe('stopped');
    expect(result.current.currentTick).toBe(0);
  });

  it('start() を呼ぶと status が running になる', () => {
    const factory = new StubSimulatorFactory();
    const store = setupStore([makePanel('p1', 'Circuit 1')]);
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
    const store = setupStore([
      makePanel('p1', 'Circuit 1'),
      makePanel('p2', 'Circuit 2'),
    ]);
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
    const store = setupStore([makePanel('p1', 'Circuit 1')]);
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
    const store = setupStore([makePanel('p1', 'Circuit 1')]);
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
    const store = setupStore([makePanel('p1', 'Circuit 1')]);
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
    const store = setupStore([makePanel('p1', 'Circuit 1')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    act(() => { result.current.start(); });
    act(() => { jest.advanceTimersByTime(200); });
    act(() => { result.current.pause(); });
    act(() => { result.current.start(); });
    act(() => { jest.advanceTimersByTime(200); });

    expect(result.current.status).toBe('running');
    expect(result.current.currentTick).toBe(2);
  });

  it('reset() を呼ぶと status が stopped になり tick が 0 に戻る', () => {
    const factory = new StubSimulatorFactory();
    const store = setupStore([makePanel('p1', 'Circuit 1')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    act(() => { result.current.start(); });
    act(() => { jest.advanceTimersByTime(400); });
    act(() => { result.current.reset(); });

    expect(result.current.status).toBe('stopped');
    expect(result.current.currentTick).toBe(0);
  });

  it('reset() 後にタイマーが止まる', () => {
    const factory = new StubSimulatorFactory();
    const store = setupStore([makePanel('p1', 'Circuit 1')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    act(() => { result.current.start(); });
    act(() => { result.current.reset(); });
    act(() => { jest.advanceTimersByTime(400); });

    expect(result.current.currentTick).toBe(0);
  });

  it('pause() 後の start() ではシミュレータが再生成されない', () => {
    const factory = new StubSimulatorFactory();
    const store = setupStore([makePanel('p1', 'Circuit 1')]);
    const { result } = renderHook(() => useSimulation(factory), {
      wrapper: createWrapper(store),
    });

    act(() => { result.current.start(); });
    act(() => { jest.advanceTimersByTime(200); });
    act(() => { result.current.pause(); });

    const countBeforeResume = factory.createdSimulators.length;

    act(() => { result.current.start(); }); // resume

    expect(factory.createdSimulators).toHaveLength(countBeforeResume);
    expect(result.current.status).toBe('running');
  });

  describe('マルチパネルシミュレーション', () => {
    it('複数パネルの同時シミュレーション: 各パネルの getCellStates で独立した結果を検証', () => {
      const input1: WasmCircuitInput = { wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }] };
      const input2: WasmCircuitInput = { wires: [{ src: [2, 2], dst: [3, 3], kind: 'negative' }] };

      const states1: WasmCellState[] = [{ x: 0, y: 0, value: true }];
      const states2: WasmCellState[] = [{ x: 2, y: 2, value: false }];

      const factory = new StubSimulatorFactory();
      factory.withStates(input1, states1).withStates(input2, states2);

      const store = setupStore([
        makePanel('p1', 'Circuit 1', input1),
        makePanel('p2', 'Circuit 2', input2),
      ]);
      const { result } = renderHook(() => useSimulation(factory), {
        wrapper: createWrapper(store),
      });

      act(() => { result.current.start(); });

      // start 直後に各パネルの初期状態が取得できる
      const cs1 = result.current.getCellStates('p1');
      const cs2 = result.current.getCellStates('p2');
      expect(cs1.get('0,0')).toBe(true);
      expect(cs2.get('2,2')).toBe(false);
    });

    it('getCellStates に存在しないパネル ID を渡すと空の CellStateMap を返す', () => {
      const factory = new StubSimulatorFactory();
      const store = setupStore([makePanel('p1', 'Circuit 1')]);
      const { result } = renderHook(() => useSimulation(factory), {
        wrapper: createWrapper(store),
      });

      act(() => { result.current.start(); });

      const cs = result.current.getCellStates('nonexistent');
      expect(cs.size).toBe(0);
    });

    it('パネルごとに異なる回路でシミュレータが生成される', () => {
      const input1: WasmCircuitInput = { wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }] };
      const input2: WasmCircuitInput = { wires: [{ src: [5, 5], dst: [6, 5], kind: 'negative' }] };

      const factory = new StubSimulatorFactory();
      const store = setupStore([
        makePanel('p1', 'Circuit 1', input1),
        makePanel('p2', 'Circuit 2', input2),
      ]);
      const { result } = renderHook(() => useSimulation(factory), {
        wrapper: createWrapper(store),
      });

      act(() => { result.current.start(); });

      expect(factory.createdInputs).toHaveLength(2);
      expect(factory.createdInputs[0]).toBe(input1);
      expect(factory.createdInputs[1]).toBe(input2);
    });
  });
});
