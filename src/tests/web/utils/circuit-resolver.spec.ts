import { describe, it, expect } from 'vitest';
import {
  applyCircuitInput,
  resolveCircuitInput,
  resolveSimulationInput,
  resolveSubPorts,
} from '../../../web/utils/circuitResolver';
import type { CircuitJson } from 'lgcell2-core';
import type { CircuitRef } from '../../../web/types/circuit';

describe('resolveCircuitInput', () => {
  const baseProject: CircuitJson = {
    wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
    modules: [{ def: 'sub1', in: [[2, 2]], out: [[3, 2]] }],
    components: [{ type: 'generator', target: [0, 0], pattern: '01' }],
    defs: {
      sub1: {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'negative' }],
        in: [[0, 0]],
        out: [[1, 0]],
      },
    },
  };

  it('Main 回路の場合 wires, modules, components を返し、defs は含めない', () => {
    const ref: CircuitRef = { main: true };
    const result = resolveCircuitInput(baseProject, ref);

    expect(result.wires).toBe(baseProject.wires);
    expect(result.modules).toBe(baseProject.modules);
    expect(result.components).toBe(baseProject.components);
    expect(result.defs).toBeUndefined();
  });

  it('サブ回路の場合、該当する定義の wires を返す', () => {
    const ref: CircuitRef = { main: false, id: 'sub1' };
    const result = resolveCircuitInput(baseProject, ref);

    expect(result.wires).toEqual([
      { src: [0, 0], dst: [1, 0], kind: 'negative' },
    ]);
  });

  it('存在しないサブ回路 ID の場合、空 wires を返す', () => {
    const ref: CircuitRef = { main: false, id: 'nonexistent' };
    const result = resolveCircuitInput(baseProject, ref);

    expect(result.wires).toEqual([]);
  });

  it('Object.prototype のプロパティ名を ID に指定しても空 wires を返す', () => {
    const ref: CircuitRef = { main: false, id: 'constructor' };
    const result = resolveCircuitInput(baseProject, ref);

    expect(result.wires).toEqual([]);
  });

  it('defs が undefined の場合、空 wires を返す', () => {
    const projectNoSubs: CircuitJson = { wires: [] };
    const ref: CircuitRef = { main: false, id: 'any' };
    const result = resolveCircuitInput(projectNoSubs, ref);

    expect(result.wires).toEqual([]);
  });
});

describe('resolveSimulationInput', () => {
  it('Main 回路に定義（defs）を加えて返す（モジュールの展開に定義が要るため）', () => {
    const project: CircuitJson = {
      wires: [{ src: [0, 0], dst: [2, 0], kind: 'positive' }],
      components: [{ type: 'generator', target: [0, 0], pattern: '01' }],
      modules: [{ def: 'inv', in: [[2, 0]], out: [[3, 0]] }],
      defs: {
        inv: {
          wires: [{ src: [0, 0], dst: [1, 0], kind: 'negative' }],
          in: [[0, 0]],
          out: [[1, 0]],
        },
      },
    };
    expect(resolveSimulationInput(project)).toEqual(project);
  });

  it('Main のモジュールから参照されない定義は含めない（ネストした参照はたどる）', () => {
    const def = (modules?: CircuitJson['modules']) => ({
      wires: [],
      in: [[0, 0]] as [number, number][],
      out: [[1, 0]] as [number, number][],
      modules,
    });
    const project: CircuitJson = {
      wires: [],
      modules: [{ def: 'outer', in: [[0, 0]], out: [[1, 0]] }],
      defs: {
        outer: def([{ def: 'inner', in: [[0, 0]], out: [[1, 0]] }]),
        inner: def(),
        // 編集途中などで core に拒否される定義でも、参照されなければ入力に含めない
        unused: def(),
      },
    };
    expect(Object.keys(resolveSimulationInput(project).defs!).sort()).toEqual([
      'inner',
      'outer',
    ]);
  });

  it('定義名が __proto__ でも自身のプロパティとして含める', () => {
    const project: CircuitJson = {
      wires: [],
      modules: [{ def: '__proto__', in: [[0, 0]], out: [[1, 0]] }],
      defs: {},
    };
    project.defs = Object.fromEntries([
      ['__proto__', { wires: [], in: [[0, 0]], out: [[1, 0]] }],
    ]);
    const defs = resolveSimulationInput(project).defs!;
    expect(Object.keys(defs)).toEqual(['__proto__']);
    expect(Object.getPrototypeOf(defs)).toBe(Object.prototype);
  });
});

describe('applyCircuitInput', () => {
  const project: CircuitJson = {
    wires: [],
    defs: { sub1: { wires: [], in: [[0, 0]], out: [[2, 0]] } },
  };
  const newInput: CircuitJson = {
    wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
  };

  it('Main 回路の場合 project 直下の wires を更新する', () => {
    const result = applyCircuitInput(project, { main: true }, newInput);
    expect(result.wires).toEqual(newInput.wires);
    expect(result.defs?.sub1?.wires).toEqual([]);
  });

  it('サブ回路の場合 該当サブ回路の wires を更新し、ポート定義は維持する', () => {
    const result = applyCircuitInput(
      project,
      { main: false, id: 'sub1' },
      newInput
    );
    expect(result.wires).toEqual([]);
    const sub = result.defs?.sub1;
    expect(sub?.wires).toEqual(newInput.wires);
    expect(sub?.in).toEqual([[0, 0]]);
    expect(project.defs?.sub1?.wires).toEqual([]);
  });

  it('定義の components（UI パーツ）が resolveCircuitInput → applyCircuitInput の往復で残る', () => {
    const withParts: CircuitJson = {
      wires: [],
      defs: {
        sub1: {
          wires: [],
          in: [[0, 0]],
          out: [[2, 0]],
          components: [
            { type: 'toggle_btn', target: [1, 0] },
            { type: 'cell_light', target: [1, 1] },
          ],
        },
      },
    };
    const ref: CircuitRef = { main: false, id: 'sub1' };
    const body = resolveCircuitInput(withParts, ref);
    expect(body.components).toEqual(withParts.defs!.sub1.components);

    const result = applyCircuitInput(withParts, ref, {
      ...body,
      wires: newInput.wires,
    });
    expect(result.defs!.sub1.components).toEqual(
      withParts.defs!.sub1.components
    );
  });

  it('定義への書き戻しで generator / tester は写さず、値が undefined のキーを作らない', () => {
    const result = applyCircuitInput(
      project,
      { main: false, id: 'sub1' },
      {
        wires: [],
        components: [
          { type: 'generator', target: [1, 0], pattern: '1' },
          { type: 'cell_light', target: [1, 1] },
        ],
      }
    );
    expect(result.defs!.sub1.components).toEqual([
      { type: 'cell_light', target: [1, 1] },
    ]);
    expect(Object.keys(result.defs!.sub1)).not.toContain('modules');
    const main = applyCircuitInput(project, { main: true }, newInput);
    expect(Object.keys(main)).not.toContain('modules');
    expect(Object.keys(main)).not.toContain('components');
  });

  it('存在しないサブ回路の場合 project をそのまま返す', () => {
    const result = applyCircuitInput(
      project,
      { main: false, id: 'none' },
      newInput
    );
    expect(result).toBe(project);
  });
});

describe('resolveSubPorts', () => {
  const project: CircuitJson = {
    wires: [],
    defs: { sub1: { wires: [], in: [[0, 1]], out: [[3, 1]] } },
  };

  it('サブ回路のポート座標を返す', () => {
    expect(resolveSubPorts(project, { main: false, id: 'sub1' })).toEqual({
      inputPorts: [{ x: 0, y: 1 }],
      outputPorts: [{ x: 3, y: 1 }],
    });
  });

  it('Main 回路・存在しないサブ回路では undefined', () => {
    expect(resolveSubPorts(project, { main: true })).toBeUndefined();
    expect(
      resolveSubPorts(project, { main: false, id: 'none' })
    ).toBeUndefined();
  });
});
