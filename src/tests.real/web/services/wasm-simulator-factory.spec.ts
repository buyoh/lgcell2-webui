import { describe, it, expect } from 'vitest';
import { WasmSimulatorFactory } from '../../../web/services/wasmSimulatorFactory';
import {
  addSubCircuit,
  relocateSubInput,
} from '../../../web/stores/projectAtom';
import { addModule } from '../../../web/services/circuitOperations';
import {
  applyCircuitInput,
  resolveSimulationInput,
} from '../../../web/utils/circuitResolver';
import { toCellStateMap } from '../../../web/services/simulationService';
import type { CircuitJson } from '../../../web/libs/lgcell2-core/lgcell2_core';

/*
 * 実際の WASM（src/web/libs/lgcell2-core/）を使い、webui が組み立てた回路を core が受け付けることを確かめる。
 * 生成物の型が古いまま（あるいは webui が旧スキーマのまま）だと、型検査を通っても core に拒否される。
 * リモートアクセスやファイル作成は行わない。
 */
describe('WasmSimulatorFactory（実際の WASM）', () => {
  it('ワイヤだけの回路を生成し、tick を bigint で進められる', () => {
    const sim = new WasmSimulatorFactory().create({
      wires: [{ src: [0, 0], dst: [1, 0], kind: 'negative' }],
    });
    expect(sim).not.toBeNull();
    // run() の tick と currentTick は「完了した tick 数」（tick 番号ではない）
    const result = sim!.run(2n);
    expect(result.tick).toBe(2n);
    expect(sim!.currentTick).toBe(2n);
    sim!.free();
  });

  it('webui の操作で作ったサブ回路とモジュールを含む回路をシミュレーションできる', () => {
    // inverter: 入力 (0,0) → 出力 (2,0) を negative で結ぶ
    let project: CircuitJson = addSubCircuit({ wires: [] }, 'inverter', 1, 1);
    project = applyCircuitInput(
      project,
      { main: false, id: 'inverter' },
      { wires: [{ src: [0, 0], dst: [2, 0], kind: 'negative' }] }
    );
    // Main: generator (0,0) → (1,0) → モジュール入力 (1,0)、出力 (2,0)
    const main = addModule(
      {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
        components: [{ type: 'generator', target: [0, 0], pattern: '1' }],
      },
      'inverter',
      project.defs!.inverter,
      { x: 1, y: 0 }
    );
    project = applyCircuitInput(project, { main: true }, main);

    const sim = new WasmSimulatorFactory().create(
      resolveSimulationInput(project)
    );
    expect(sim).not.toBeNull();
    // 入力 1 が反転されて出力 0 になる。モジュール内の 1 段分の伝搬を待つため数 tick 進める
    const cells = toCellStateMap(sim!.run(4n).cells);
    expect(cells.get('1,0')).toBe(true);
    expect(cells.get('2,0')).toBe(false);
    sim!.free();
  });

  it('値が undefined のキーを含む回路も生成できる（型付きコンストラクタでは json エラーになっていた）', () => {
    const sim = new WasmSimulatorFactory().create({
      wires: [{ src: [0, 0], dst: [1, 0], kind: 'negative' }],
      components: undefined,
      modules: undefined,
      defs: undefined,
    });
    expect(sim).not.toBeNull();
    sim!.free();
  });

  it('core に拒否される定義があっても、Main が参照していなければシミュレーションできる', () => {
    // 入力ポート列より左にワイヤがある（帯制約 sub-cell-outside-band に反する）編集途中のサブ回路
    let project: CircuitJson = addSubCircuit(
      { wires: [{ src: [0, 0], dst: [1, 0], kind: 'negative' }] },
      'wip',
      1,
      1
    );
    project = relocateSubInput(project, 'wip', { x: 5, y: 0 });
    project = applyCircuitInput(
      project,
      { main: false, id: 'wip' },
      { wires: [{ src: [0, 3], dst: [1, 3], kind: 'positive' }] }
    );
    const factory = new WasmSimulatorFactory();
    // 前提: 定義をそのまま渡すと core に拒否される
    expect(factory.create(project)).toBeNull();

    const sim = factory.create(resolveSimulationInput(project));
    expect(sim).not.toBeNull();
    sim!.free();
  });

  it('core が拒否する回路（旧スキーマ）は null を返す', () => {
    const legacy = {
      wires: [],
      sub_circuits: {},
    } as unknown as CircuitJson;
    expect(new WasmSimulatorFactory().create(legacy)).toBeNull();
  });
});
