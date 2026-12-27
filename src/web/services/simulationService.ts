import type {
  CircuitJson,
  WasmCellState,
  WasmInteractiveInput,
  WasmTickResult,
} from 'lgcell2-core';
import type { CellStateMap, Pos } from '../types/circuit';

/**
 * テスト用依存性注入に対応したシミュレータのインターフェース。
 * WasmSimulator がそのまま実装する。tick 数・tick 番号は core に合わせて bigint で扱う
 */
export interface ISimulator {
  run(ticks: bigint): WasmTickResult;
  getState(): WasmCellState[];
  /** パスが指すインスタンスの、定義のローカル座標のセルの値。セルがなければ undefined。パスが無効なら throw */
  getInstanceCell(path: string, x: number, y: number): boolean | undefined;
  /** ボタンの値を設定する。値は次の tick の開始時に書き込まれる。path は空文字列（ルート） */
  setInteractiveInput(path: string, x: number, y: number, value: boolean): void;
  /** ボタンの一覧と、現在の値（次の tick で書き込まれる値） */
  getInteractiveInputs(): WasmInteractiveInput[];
  /** 経過時間を ms ミリ秒進める（tick は進めない）。次の tick の開始時から clock に効く */
  advanceTime(ms: number): void;
  readonly currentTick: bigint;
  free(): void;
}

/** core が回路を拒否した理由。WasmErrorInfo を webui の命名に合わせたもの */
export interface SimulatorError {
  code: string;
  message: string;
  /** エラーが見つかった定義名（外側から）。ルート回路なら空配列 */
  subCircuitPath: string[];
  /** 関係するセル。subCircuitPath が空でなければ、最も内側の定義のローカル座標 */
  pos: Pos | null;
}

/** シミュレータの生成結果。失敗したら理由を持つ */
export type CreateSimulatorResult =
  | { ok: true; simulator: ISimulator }
  | { ok: false; error: SimulatorError };

/** ISimulator を生成するファクトリのインターフェース */
export interface ISimulatorFactory {
  /** 生成できない回路（core が拒否する回路）なら ok: false と理由を返す */
  create(input: CircuitJson): CreateSimulatorResult;
}

/** WasmCellState[] を CellStateMap に変換する */
export function toCellStateMap(cells: WasmCellState[]): CellStateMap {
  const map = new Map<string, boolean>();
  for (const cell of cells) {
    map.set(`${cell.x},${cell.y}`, cell.value);
  }
  return map;
}

function isPair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'number' &&
    typeof value[1] === 'number'
  );
}

/**
 * core が throw した値を SimulatorError に写す。
 * code（文字列）を持たない値（core の外の例外など）は code: 'unknown' にする
 */
export function toSimulatorError(e: unknown): SimulatorError {
  if (typeof e === 'object' && e !== null && 'code' in e) {
    const info = e as {
      code: unknown;
      message?: unknown;
      sub_circuit_path?: unknown;
      pos?: unknown;
    };
    if (typeof info.code === 'string') {
      const path = Array.isArray(info.sub_circuit_path)
        ? info.sub_circuit_path.filter(
            (name): name is string => typeof name === 'string'
          )
        : [];
      return {
        code: info.code,
        message: typeof info.message === 'string' ? info.message : '',
        subCircuitPath: path,
        pos: isPair(info.pos) ? { x: info.pos[0], y: info.pos[1] } : null,
      };
    }
  }
  return {
    code: 'unknown',
    message: String(e),
    subCircuitPath: [],
    pos: null,
  };
}
