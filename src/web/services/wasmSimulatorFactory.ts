import {
  WasmSimulator,
  type WasmCircuitInput,
} from '../libs/lgcell2-core/lgcell2_core';
import type { ISimulator, ISimulatorFactory } from './simulationService';

/** WasmSimulator を生成する本番用ファクトリ */
export class WasmSimulatorFactory implements ISimulatorFactory {
  create(input: WasmCircuitInput): ISimulator | null {
    try {
      return new WasmSimulator(input);
    } catch {
      return null;
    }
  }
}
