import { assert, describe, it, expect } from 'vitest';
import { WasmSimulatorFactory } from '../../../web/services/wasmSimulatorFactory';
import {
  addSubCircuit,
  relocateSubInput,
} from '../../../web/stores/projectAtom';
import { addModule } from '../../../web/services/circuitOperations';
import {
  componentCellKeys,
  placeUiPart,
} from '../../../web/services/ui-part-operations';
import {
  applyCircuitInput,
  resolveSimulationInput,
} from '../../../web/utils/circuitResolver';
import {
  toCellStateMap,
  type ISimulator,
} from '../../../web/services/simulationService';
import type { CircuitJson } from 'lgcell2-core';

/** 生成に成功することを確かめて、シミュレータを返す */
function createOk(input: CircuitJson): ISimulator {
  const result = new WasmSimulatorFactory().create(input);
  assert(result.ok, result.ok ? '' : result.error.message);
  return result.simulator;
}

/*
 * 実際の WASM（packages/lgcell2-core/）を使い、webui が組み立てた回路を core が受け付けることを確かめる。
 * 生成物の型が古いまま（あるいは webui が旧スキーマのまま）だと、型検査を通っても core に拒否される。
 * リモートアクセスやファイル作成は行わない。
 */
describe('WasmSimulatorFactory（実際の WASM）', () => {
  it('ワイヤだけの回路を生成し、tick を bigint で進められる', () => {
    const sim = createOk({
      wires: [{ s: [0, 0], d: [1, 0], k: 'n' }],
    });
    // run() の tick と currentTick は「完了した tick 数」（tick 番号ではない）
    const result = sim.run(2n);
    expect(result.tick).toBe(2n);
    expect(sim.currentTick).toBe(2n);
    sim.free();
  });

  it('webui の操作で作ったサブ回路とモジュールを含む回路をシミュレーションできる', () => {
    // inverter: 入力 (0,0) → 出力 (3,0) を negative で結ぶ
    let project: CircuitJson = addSubCircuit({ wires: [] }, 'inverter', 1, 1);
    const inverter = project.defs!.inverter;
    project = applyCircuitInput(
      project,
      { main: false, id: 'inverter' },
      {
        wires: [{ s: inverter.in[0], d: inverter.out[0], k: 'n' }],
      }
    );
    // Main: generator (0,0) → (1,0) → モジュール入力 (1,0)、出力 (2,0)
    const main = addModule(
      {
        wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
        components: [{ type: 'generator', target: [0, 0], pattern: '1' }],
      },
      'inverter',
      { in: [[1, 0]], out: [[2, 0]] },
      'inverter0'
    );
    project = applyCircuitInput(project, { main: true }, main);

    const sim = createOk(resolveSimulationInput(project));
    // 入力 1 が反転されて出力 0 になる。モジュール内の 1 段分の伝搬を待つため数 tick 進める
    const cells = toCellStateMap(sim.run(4n).cells);
    expect(cells.get('1,0')).toBe(true);
    expect(cells.get('2,0')).toBe(false);
    sim.free();
  });

  it('値が undefined のキーを含む回路も生成できる（型付きコンストラクタでは json エラーになっていた）', () => {
    const sim = createOk({
      wires: [{ s: [0, 0], d: [1, 0], k: 'n' }],
      components: undefined,
      modules: undefined,
      defs: undefined,
    });
    expect(sim.currentTick).toBe(0n);
    sim.free();
  });

  it('core に拒否される定義があっても、Main が参照していなければシミュレーションできる', () => {
    // 入力ポート列より左にワイヤがある（帯制約 sub-cell-outside-band に反する）編集途中のサブ回路
    let project: CircuitJson = addSubCircuit(
      { wires: [{ s: [0, 0], d: [1, 0], k: 'n' }] },
      'wip',
      1,
      1
    );
    project = relocateSubInput(project, 'wip', { x: 5, y: 0 });
    project = applyCircuitInput(
      project,
      { main: false, id: 'wip' },
      { wires: [{ s: [0, 3], d: [1, 3], k: 'p' }] }
    );
    // 前提: 定義をそのまま渡すと core に拒否される
    expect(new WasmSimulatorFactory().create(project).ok).toBe(false);

    const sim = createOk(resolveSimulationInput(project));
    expect(sim.currentTick).toBe(0n);
    sim.free();
  });

  it('core が拒否する回路（旧スキーマ）は ok: false を返す', () => {
    const legacy = {
      wires: [],
      sub_circuits: {},
    } as unknown as CircuitJson;
    const result = new WasmSimulatorFactory().create(legacy);
    assert(!result.ok);
    expect(result.error.code).toBe('json');
  });

  it('失敗の理由（code・message・subCircuitPath・pos）を SimulatorError に写す', () => {
    // 定義 wip の中のワイヤ (0,3) が、入力ポート列 x=5 より左（帯の外）
    const project: CircuitJson = {
      wires: [],
      defs: {
        wip: {
          wires: [{ s: [0, 3], d: [6, 3], k: 'p' }],
          in: [[5, 0]],
          out: [[8, 0]],
        },
      },
    };
    const result = new WasmSimulatorFactory().create(project);
    assert(!result.ok);
    expect(result.error.code).toBe('sub-cell-outside-band');
    expect(result.error.message).not.toBe('');
    expect(result.error.subCircuitPath).toEqual(['wip']);
    expect(result.error.pos).toEqual({ x: 0, y: 3 });
  });

  it('placeUiPart で置いた toggle_btn と cell_light を core が受け付け、ボタンの値がライトのセルに届く', () => {
    let circuit: CircuitJson = {
      wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
    };
    for (const [kind, pos] of [
      ['toggle_btn', { x: 0, y: 0 }],
      ['cell_light', { x: 1, y: 0 }],
    ] as const) {
      const placed = placeUiPart(circuit, kind, pos);
      assert(placed.success);
      circuit = placed.circuitInput;
    }

    const sim = createOk(circuit);
    expect(sim.getInteractiveInputs()).toEqual([
      { instance: '', x: 0, y: 0, kind: 'toggle_btn', value: false },
    ]);
    sim.setInteractiveInput('', 0, 0, true);
    const cells = toCellStateMap(sim.run(1n).cells);
    expect(cells.get('1,0')).toBe(true);
    sim.free();
  });

  it('ネストした定義の中のセルを、インスタンスパスで getInstanceCell から読める', () => {
    // double_inverter の中に inverter を i0・i1 として 2 段つなぐ
    const project: CircuitJson = {
      wires: [],
      components: [{ type: 'generator', target: [0, 0], pattern: '1' }],
      modules: [
        { name: 'a0', def: 'double_inverter', in: [[0, 0]], out: [[1, 0]] },
      ],
      defs: {
        inverter: {
          wires: [{ s: [0, 0], d: [1, 0], k: 'n' }],
          in: [[0, 0]],
          out: [[1, 0]],
        },
        double_inverter: {
          wires: [],
          in: [[0, 0]],
          out: [[3, 0]],
          modules: [
            { name: 'i0', def: 'inverter', in: [[0, 0]], out: [[1, 0]] },
            { name: 'i1', def: 'inverter', in: [[1, 0]], out: [[3, 0]] },
          ],
        },
      },
    };
    const sim = createOk(resolveSimulationInput(project));
    sim.run(8n);
    // i1 の出力 (1,0)（ローカル座標）は 2 回反転して入力と同じ 1
    expect(sim.getInstanceCell('a0/i1', 1, 0)).toBe(true);
    expect(sim.getInstanceCell('a0/i0', 1, 0)).toBe(false);
    expect(() => sim.getInstanceCell('a0/none', 0, 0)).toThrow();
    sim.free();
  });

  it('シミュレータは advanceTime を持ち、"1" の clock は 1000ms 進めた後の tick で true になる', () => {
    const sim = createOk({
      wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
      components: [{ type: 'clock', target: [0, 0], interval: '1' }],
    });
    const before = toCellStateMap(sim.run(1n).cells);
    expect(before.get('0,0')).toBe(false);
    sim.advanceTime(999);
    expect(toCellStateMap(sim.run(1n).cells).get('0,0')).toBe(false);
    sim.advanceTime(1);
    expect(toCellStateMap(sim.run(1n).cells).get('0,0')).toBe(true);
    sim.free();
  });

  it('cell_color3_light の 3 端子が getState に現れ、右下のマスは現れない（componentCells と core が一致する）', () => {
    const input: CircuitJson = {
      wires: [],
      components: [{ type: 'cell_color3_light', target: [2, 3] }],
    };
    const sim = createOk(input);
    const keys = sim
      .getState()
      .map((c) => `${c.x},${c.y}`)
      .sort();
    expect(keys).toEqual([...componentCellKeys(input)].sort());
    expect(keys).toEqual(['2,3', '2,4', '3,3']);
    sim.free();
  });
});
