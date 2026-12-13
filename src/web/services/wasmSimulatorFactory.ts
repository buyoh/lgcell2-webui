import { WasmSimulator, type CircuitJson } from 'lgcell2-core';
import {
  toSimulatorError,
  type CreateSimulatorResult,
  type ISimulatorFactory,
} from './simulationService';

/** WasmSimulator を生成する本番用ファクトリ */
export class WasmSimulatorFactory implements ISimulatorFactory {
  create(input: CircuitJson): CreateSimulatorResult {
    try {
      // バグ修正: 回路データは `modules: undefined` のような値が undefined のキーを含むことがあり
      // （resolveSimulationInput など）、型付きコンストラクタ（new WasmSimulator(input)）はそれを拒否する（コード json）。
      // JSON 文字列にすると undefined のキーは落ちるため、fromJson で構築する。
      return {
        ok: true,
        simulator: WasmSimulator.fromJson(JSON.stringify(input)),
      };
    } catch (e) {
      return { ok: false, error: toSimulatorError(e) };
    }
  }
}
