import { resolveCircuitInput } from '../../web/utils/circuitResolver';
import type { WasmCircuitInput } from '../../web/libs/lgcell2-core/lgcell2_core';
import type { CircuitRef } from '../../web/types/circuit';

describe('resolveCircuitInput', () => {
  const baseProject: WasmCircuitInput = {
    wires: [{ src: { x: 0, y: 0 }, dst: { x: 1, y: 0 }, kind: 'positive' }],
    modules: [{ id: 'sub1', pos: { x: 2, y: 2 } }],
    generators: [{ pos: { x: 3, y: 3 }, interval: 5 }],
    sub_circuits: new Map([
      [
        'sub1',
        {
          wires: [
            { src: { x: 0, y: 0 }, dst: { x: 0, y: 1 }, kind: 'negative' },
          ],
          sub_input: [],
          sub_output: [],
        },
      ],
    ]),
  };

  it('Main 回路の場合 wires, modules, generators を返す', () => {
    const ref: CircuitRef = { main: true };
    const result = resolveCircuitInput(baseProject, ref);

    expect(result.wires).toBe(baseProject.wires);
    expect(result.modules).toBe(baseProject.modules);
    expect(result.generators).toBe(baseProject.generators);
  });

  it('サブ回路の場合、該当 sub_circuit の wires を返す', () => {
    const ref: CircuitRef = { main: false, id: 'sub1' };
    const result = resolveCircuitInput(baseProject, ref);

    expect(result.wires).toEqual([
      { src: { x: 0, y: 0 }, dst: { x: 0, y: 1 }, kind: 'negative' },
    ]);
  });

  it('存在しないサブ回路 ID の場合、空 wires を返す', () => {
    const ref: CircuitRef = { main: false, id: 'nonexistent' };
    const result = resolveCircuitInput(baseProject, ref);

    expect(result.wires).toEqual([]);
  });

  it('sub_circuits が undefined の場合、空 wires を返す', () => {
    const projectNoSubs: WasmCircuitInput = { wires: [] };
    const ref: CircuitRef = { main: false, id: 'any' };
    const result = resolveCircuitInput(projectNoSubs, ref);

    expect(result.wires).toEqual([]);
  });
});
