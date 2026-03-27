import React from 'react';
import { renderHook, act } from '@testing-library/react';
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

  create(input: WasmCircuitInput): ISimulator {
    this.createdInputs.push(input);
    const sim = new StubSimulator();
    this.createdSimulators.push(sim);
    return sim;
  }
}

const sampleInput: WasmCircuitInput = {
  wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
};

describe('useSimulation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('初期状態は stopped, tick=0', () => {
    const factory = new StubSimulatorFactory();
    const { result } = renderHook(() => useSimulation(sampleInput, factory));

    expect(result.current.status).toBe('stopped');
    expect(result.current.currentTick).toBe(0);
  });

  it('マウント時にシミュレータが1つ生成される', () => {
    const factory = new StubSimulatorFactory();
    renderHook(() => useSimulation(sampleInput, factory));

    expect(factory.createdSimulators).toHaveLength(1);
  });

  it('start() を呼ぶと status が running になる', () => {
    const factory = new StubSimulatorFactory();
    const { result } = renderHook(() => useSimulation(sampleInput, factory));

    act(() => {
      result.current.start();
    });

    expect(result.current.status).toBe('running');
  });

  it('start() 後に 200ms 経過すると tick が進む', () => {
    const factory = new StubSimulatorFactory();
    const { result } = renderHook(() => useSimulation(sampleInput, factory));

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
    const { result } = renderHook(() => useSimulation(sampleInput, factory));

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
    const { result } = renderHook(() => useSimulation(sampleInput, factory));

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
    const { result } = renderHook(() => useSimulation(sampleInput, factory));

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
    const { result } = renderHook(() => useSimulation(sampleInput, factory));

    act(() => { result.current.start(); });
    act(() => { jest.advanceTimersByTime(400); });
    act(() => { result.current.reset(); });

    expect(result.current.status).toBe('stopped');
    expect(result.current.currentTick).toBe(0);
  });

  it('reset() は新しいシミュレータを生成する', () => {
    const factory = new StubSimulatorFactory();
    const { result } = renderHook(() => useSimulation(sampleInput, factory));

    act(() => { result.current.reset(); });

    expect(factory.createdSimulators).toHaveLength(2);
  });

  it('reset() 後にタイマーが止まる', () => {
    const factory = new StubSimulatorFactory();
    const { result } = renderHook(() => useSimulation(sampleInput, factory));

    act(() => { result.current.start(); });
    act(() => { result.current.reset(); });
    act(() => { jest.advanceTimersByTime(400); });

    expect(result.current.currentTick).toBe(0);
  });

  it('circuitInput が変更されてもシミュレータは再生成されない', () => {
    const factory = new StubSimulatorFactory();
    const newInput: WasmCircuitInput = {
      wires: [
        { src: [0, 0], dst: [1, 0], kind: 'positive' },
        { src: [1, 0], dst: [2, 0], kind: 'negative' },
      ],
    };
    const { result, rerender } = renderHook(
      ({ input }) => useSimulation(input, factory),
      { initialProps: { input: sampleInput } }
    );

    expect(factory.createdSimulators).toHaveLength(1);

    act(() => {
      rerender({ input: newInput });
    });

    expect(factory.createdSimulators).toHaveLength(1);
  });

  it('circuitInput が変更されても実行中の status は維持される', () => {
    const factory = new StubSimulatorFactory();
    const newInput: WasmCircuitInput = {
      wires: [
        { src: [0, 0], dst: [1, 0], kind: 'positive' },
        { src: [1, 0], dst: [2, 0], kind: 'negative' },
      ],
    };
    const { result, rerender } = renderHook(
      ({ input }) => useSimulation(input, factory),
      { initialProps: { input: sampleInput } }
    );

    act(() => { result.current.start(); });
    expect(result.current.status).toBe('running');

    act(() => {
      rerender({ input: newInput });
    });

    expect(result.current.status).toBe('running');
  });

  it('circuitInput 変更後に reset() を呼ぶと最新の回路でシミュレータが生成される', () => {
    const factory = new StubSimulatorFactory();
    const newInput: WasmCircuitInput = {
      wires: [
        { src: [0, 0], dst: [1, 0], kind: 'positive' },
        { src: [1, 0], dst: [2, 0], kind: 'negative' },
      ],
    };
    const { result, rerender } = renderHook(
      ({ input }) => useSimulation(input, factory),
      { initialProps: { input: sampleInput } }
    );

    act(() => {
      rerender({ input: newInput });
    });

    // circuitInput 変更だけではシミュレータは再生成されない
    expect(factory.createdSimulators).toHaveLength(1);

    act(() => {
      result.current.reset();
    });

    // reset() で最新の回路を用いたシミュレータが生成される
    expect(factory.createdSimulators).toHaveLength(2);
    expect(factory.createdInputs[1]).toEqual(newInput);
  });

  it('start() を呼ぶと最新の circuitInput でシミュレータが生成される', () => {
    const factory = new StubSimulatorFactory();
    const newInput: WasmCircuitInput = {
      wires: [
        { src: [0, 0], dst: [1, 0], kind: 'positive' },
        { src: [1, 0], dst: [2, 0], kind: 'negative' },
      ],
    };
    const { result, rerender } = renderHook(
      ({ input }) => useSimulation(input, factory),
      { initialProps: { input: sampleInput } }
    );

    // 回路を更新（この時点ではシミュレータは再生成されない）
    act(() => {
      rerender({ input: newInput });
    });

    // start() で最新の回路でシミュレータが生成される
    act(() => {
      result.current.start();
    });

    expect(factory.createdSimulators).toHaveLength(2);
    expect(factory.createdInputs[1]).toEqual(newInput);
  });

  it('pause() 後の start() ではシミュレータが再生成されない', () => {
    const factory = new StubSimulatorFactory();
    const { result } = renderHook(() => useSimulation(sampleInput, factory));

    act(() => { result.current.start(); });
    act(() => { jest.advanceTimersByTime(200); });
    act(() => { result.current.pause(); });

    const countBeforeResume = factory.createdSimulators.length;

    act(() => { result.current.start(); }); // resume

    expect(factory.createdSimulators).toHaveLength(countBeforeResume);
    expect(result.current.status).toBe('running');
  });

  it('pause() 中に circuitInput が変更された場合、start() でシミュレータが再生成される', () => {
    const factory = new StubSimulatorFactory();
    const newInput: WasmCircuitInput = {
      wires: [
        { src: [0, 0], dst: [1, 0], kind: 'positive' },
        { src: [1, 0], dst: [2, 0], kind: 'negative' },
      ],
    };
    const { result, rerender } = renderHook(
      ({ input }) => useSimulation(input, factory),
      { initialProps: { input: sampleInput } }
    );

    // start → pause
    act(() => { result.current.start(); });
    act(() => { jest.advanceTimersByTime(200); });
    act(() => { result.current.pause(); });

    const countBeforePauseResume = factory.createdSimulators.length;

    // pause 中に回路を変更
    act(() => { rerender({ input: newInput }); });

    // start() で最新の回路でシミュレータが再生成される
    act(() => { result.current.start(); });

    expect(factory.createdSimulators).toHaveLength(countBeforePauseResume + 1);
    expect(factory.createdInputs[factory.createdInputs.length - 1]).toEqual(newInput);
    expect(result.current.status).toBe('running');
    // tick は 0 にリセットされる
    expect(result.current.currentTick).toBe(0);
  });
});
