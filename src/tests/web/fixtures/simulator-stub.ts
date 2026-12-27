import type {
  CircuitJson,
  WasmButtonKind,
  WasmCellState,
  WasmInteractiveInput,
  WasmTickResult,
} from 'lgcell2-core';
import type {
  CreateSimulatorResult,
  ISimulator,
  ISimulatorFactory,
  SimulatorError,
} from '../../../web/services/simulationService';

/** setInteractiveInput の呼び出しの記録 */
export interface InteractiveInputCall {
  path: string;
  x: number;
  y: number;
  value: boolean;
}

const BUTTON_KINDS: ReadonlySet<string> = new Set<WasmButtonKind>([
  'toggle_btn',
  'pulse_btn',
  'push_btn',
]);

function isButtonKind(type: string): type is WasmButtonKind {
  return BUTTON_KINDS.has(type);
}

/** core が throw する値と同じ形のエラー */
function coreError(code: string, message: string): Error {
  return Object.assign(new Error(message), {
    code,
    sub_circuit_path: [],
    pos: null,
  });
}

/**
 * テスト用のシミュレータ。値は固定のセル状態を返す。
 * ボタンの値は setInteractiveInput で変わり、pulse は run の後で false に戻る（core の挙動を真似る）
 */
export class SimulatorStub implements ISimulator {
  private tick = 0n;
  freed = false;
  readonly interactiveInputCalls: InteractiveInputCall[] = [];
  /** advanceTime に渡された値（呼ばれた順） */
  readonly advancedTimes: number[] = [];

  constructor(
    private readonly states: WasmCellState[] = [],
    private buttons: WasmInteractiveInput[] = [],
    /** インスタンスパス → ("x,y" → 値)。ここにないパスは unknown-instance を throw する */
    private instanceCells: Map<string, Map<string, boolean>> = new Map()
  ) {}

  run(ticks: bigint): WasmTickResult {
    this.tick += ticks;
    this.buttons = this.buttons.map((b) =>
      b.kind === 'pulse_btn' ? { ...b, value: false } : b
    );
    return { tick: this.tick, cells: this.states };
  }

  getState(): WasmCellState[] {
    return this.states;
  }

  getInstanceCell(path: string, x: number, y: number): boolean | undefined {
    const cells = this.instanceCells.get(path);
    if (!cells) {
      throw coreError('unknown-instance', `unknown instance path: "${path}"`);
    }
    return cells.get(`${x},${y}`);
  }

  setInteractiveInput(
    path: string,
    x: number,
    y: number,
    value: boolean
  ): void {
    const index = this.buttons.findIndex(
      (b) => b.instance === path && b.x === x && b.y === y
    );
    if (index < 0) {
      throw coreError('not-interactive-input', `not a button: (${x}, ${y})`);
    }
    this.interactiveInputCalls.push({ path, x, y, value });
    this.buttons = this.buttons.map((b, i) =>
      i === index ? { ...b, value } : b
    );
  }

  getInteractiveInputs(): WasmInteractiveInput[] {
    return this.buttons.map((b) => ({ ...b }));
  }

  advanceTime(ms: number): void {
    this.advancedTimes.push(ms);
  }

  get currentTick(): bigint {
    return this.tick;
  }

  free(): void {
    this.freed = true;
  }
}

/**
 * テスト用のファクトリ。入力（wires / components / modules）ごとに返すセル状態を決められる。
 * input.components のボタンを、シミュレータのボタン（値 false）として読む
 */
export class SimulatorFactoryStub implements ISimulatorFactory {
  readonly createdSimulators: SimulatorStub[] = [];
  readonly createdInputs: CircuitJson[] = [];
  private readonly statesPerInput = new Map<string, WasmCellState[]>();
  private instanceCells = new Map<string, Map<string, boolean>>();
  private instanceButtons: WasmInteractiveInput[] = [];
  private failure: SimulatorError | null = null;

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

  /** 生成するシミュレータの getInstanceCell が返す値。キーはインスタンスパス、値は "x,y" → 値 */
  withInstanceCells(cells: Record<string, Record<string, boolean>>): this {
    this.instanceCells = new Map(
      Object.entries(cells).map(([path, values]) => [
        path,
        new Map(Object.entries(values)),
      ])
    );
    return this;
  }

  /**
   * 生成するシミュレータに足す、インスタンスの中のボタン（instance が空でないもの）。
   * create は input.components（ルート）からしかボタンを作らないため、インスタンスのボタンはここで与える
   */
  withInstanceButtons(buttons: WasmInteractiveInput[]): this {
    this.instanceButtons = buttons.map((b) => ({ ...b }));
    return this;
  }

  /** 以降の create を error で失敗させる（null で成功に戻す） */
  failWith(error: SimulatorError | null): this {
    this.failure = error;
    return this;
  }

  create(input: CircuitJson): CreateSimulatorResult {
    this.createdInputs.push(input);
    if (this.failure) return { ok: false, error: this.failure };
    const states = this.statesPerInput.get(this.keyOf(input)) ?? [];
    const buttons: WasmInteractiveInput[] = (input.components ?? []).flatMap(
      (c) =>
        isButtonKind(c.type)
          ? [
              {
                instance: '',
                x: c.target[0],
                y: c.target[1],
                kind: c.type,
                value: false,
              },
            ]
          : []
    );
    const sim = new SimulatorStub(
      states,
      [...buttons, ...this.instanceButtons.map((b) => ({ ...b }))],
      this.instanceCells
    );
    this.createdSimulators.push(sim);
    return { ok: true, simulator: sim };
  }
}

/** 常に生成に失敗するファクトリ（シミュレーションを扱わないテスト用） */
export function failingSimulatorFactory(
  error: SimulatorError = {
    code: 'unknown',
    message: 'stub',
    subCircuitPath: [],
    pos: null,
  }
): SimulatorFactoryStub {
  return new SimulatorFactoryStub().failWith(error);
}
