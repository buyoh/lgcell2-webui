import {
  WasmSimulator,
  type CircuitJson,
} from '../libs/lgcell2-core/lgcell2_core';
import type { ISimulator, ISimulatorFactory } from './simulationService';

/** WasmSimulator を生成する本番用ファクトリ */
export class WasmSimulatorFactory implements ISimulatorFactory {
  create(input: CircuitJson): ISimulator | null {
    try {
      // バグ修正: webui の回路データは `modules: undefined` のように値が undefined のキーを含むことがある
      // （resolveCircuitInput / applyCircuitInput が省略可能なフィールドをそのまま写すため）。
      // 型付きコンストラクタ（new WasmSimulator(input)）は、キーがあって値が undefined の配列フィールドを
      // 拒否する（コード json）。JSON 文字列にすると undefined のキーは落ちるため、fromJson で構築する。
      return WasmSimulator.fromJson(JSON.stringify(input));
    } catch {
      return null;
    }
  }
}
