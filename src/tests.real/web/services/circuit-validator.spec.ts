import { describe, it, expect } from 'vitest';
import type { CircuitJson, DefJson } from 'lgcell2-core';
import {
  CircuitValidatorImpl,
  DEPENDENCY_HAS_PROBLEM,
} from '../../../web/services/circuit-validator';
import { WasmSimulatorFactory } from '../../../web/services/wasmSimulatorFactory';
import defaultCircuitJson from '../../../web/resources/default-circuit.json';

/*
 * 実際の WASM で、core に構築させた結果を問題として集められることを確かめる。
 * リモートアクセスやファイル作成は行わない。
 */
function validate(project: CircuitJson) {
  return new CircuitValidatorImpl(new WasmSimulatorFactory()).validate(project);
}

/** 入力 (0,0) → 出力 (3,0) を反転する定義 */
const inverter: DefJson = {
  wires: [{ s: [0, 0], d: [3, 0], k: 'n' }],
  in: [[0, 0]],
  out: [[3, 0]],
};

describe('CircuitValidatorImpl（実際の WASM）', () => {
  it('初期表示の回路（default-circuit.json）を core が受け付ける', () => {
    // JSON の import は k が string に推論され、projectAtom の as キャストでは
    // 回路 JSON のスキーマの変更（キーや極性の値）に気付けないため、実際の core で確かめる
    expect(validate(defaultCircuitJson as CircuitJson)).toEqual([]);
  });

  it('正常なプロジェクトは問題 0 件', () => {
    expect(
      validate({
        wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
        modules: [
          { name: 'inv0', def: 'inverter', in: [[1, 0]], out: [[2, 0]] },
        ],
        defs: { inverter },
      })
    ).toEqual([]);
  });

  it('定義の帯の違反を、その定義の sub-cell-outside-band と pos で返す', () => {
    const problems = validate({
      wires: [],
      defs: {
        wip: {
          wires: [{ s: [-1, 0], d: [1, 0], k: 'p' }],
          in: [[0, 0]],
          out: [[3, 0]],
        },
      },
    });
    expect(problems).toEqual([
      {
        circuit: { main: false, id: 'wip' },
        code: 'sub-cell-outside-band',
        message: 'セルが入力ポート列と出力ポート列の間（帯）にありません',
        pos: { x: -1, y: 0 },
      },
    ]);
  });

  it('循環する定義には circular-dependency、それを使う Main には依存先の問題を付ける', () => {
    const problems = validate({
      wires: [],
      modules: [{ def: 'a', in: [[0, 0]], out: [[1, 0]] }],
      defs: {
        a: {
          ...inverter,
          modules: [{ def: 'b', in: [[1, 0]], out: [[2, 0]] }],
        },
        b: {
          ...inverter,
          modules: [{ def: 'a', in: [[1, 0]], out: [[2, 0]] }],
        },
      },
    });
    expect(problems.map((p) => [p.circuit, p.code])).toEqual([
      [{ main: true }, DEPENDENCY_HAS_PROBLEM],
      [{ main: false, id: 'a' }, 'circular-dependency'],
      [{ main: false, id: 'b' }, 'circular-dependency'],
    ]);
  });

  it('ポートが空の定義のモジュールを置いた Main に module-port-empty を付ける（定義だけなら問題にしない）', () => {
    const problems = validate({
      wires: [],
      modules: [{ def: 'empty', in: [], out: [[1, 0]] }],
      defs: { empty: { wires: [], in: [], out: [[3, 0]] } },
    });
    expect(problems.map((p) => [p.circuit, p.code])).toEqual([
      [{ main: true }, 'module-port-empty'],
    ]);
  });
});
