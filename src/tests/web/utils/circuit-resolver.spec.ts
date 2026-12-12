import { describe, it, expect } from 'vitest';
import {
  applyCircuitInput,
  resolveCircuitInput,
  resolveSubPorts,
} from '../../../web/utils/circuitResolver';
import type { WasmCircuitInput } from '../../../web/libs/lgcell2-core/lgcell2_core';
import type { CircuitRef } from '../../../web/types/circuit';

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

describe('applyCircuitInput', () => {
  const project: WasmCircuitInput = {
    wires: [],
    sub_circuits: new Map([
      ['sub1', { wires: [], sub_input: [[0, 0]], sub_output: [[2, 0]] }],
    ]),
  };
  const newInput: WasmCircuitInput = {
    wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
  };

  it('Main 回路の場合 project 直下の wires を更新する', () => {
    const result = applyCircuitInput(project, { main: true }, newInput);
    expect(result.wires).toEqual(newInput.wires);
    expect(result.sub_circuits?.get('sub1')?.wires).toEqual([]);
  });

  it('サブ回路の場合 該当サブ回路の wires を更新し、ポート定義は維持する', () => {
    const result = applyCircuitInput(
      project,
      { main: false, id: 'sub1' },
      newInput
    );
    expect(result.wires).toEqual([]);
    const sub = result.sub_circuits?.get('sub1');
    expect(sub?.wires).toEqual(newInput.wires);
    expect(sub?.sub_input).toEqual([[0, 0]]);
    expect(project.sub_circuits?.get('sub1')?.wires).toEqual([]);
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
  const project: WasmCircuitInput = {
    wires: [],
    sub_circuits: new Map([
      ['sub1', { wires: [], sub_input: [[0, 1]], sub_output: [[3, 1]] }],
    ]),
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
