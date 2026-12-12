import { describe, it, expect } from 'vitest';
import { parseCircuit } from '../../../web/services/circuitParser';
import type { WasmCircuitInput } from '../../../web/libs/lgcell2-core/lgcell2_core';

describe('parseCircuit', () => {
  it('ワイヤの端点からセルを抽出する', () => {
    const input: WasmCircuitInput = {
      wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
    };
    const circuit = parseCircuit(input);
    expect(circuit.cells).toHaveLength(2);
    expect(circuit.cells).toEqual(
      expect.arrayContaining([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      ])
    );
  });

  it('重複する端点は1つにまとめられる', () => {
    const input: WasmCircuitInput = {
      wires: [
        { src: [0, 0], dst: [1, 0], kind: 'positive' },
        { src: [1, 0], dst: [0, 0], kind: 'negative' },
      ],
    };
    const circuit = parseCircuit(input);
    expect(circuit.cells).toHaveLength(2);
  });

  it('ワイヤ情報が正しくパースされる', () => {
    const input: WasmCircuitInput = {
      wires: [{ src: [2, 3], dst: [4, 5], kind: 'negative' }],
    };
    const circuit = parseCircuit(input);
    expect(circuit.wires).toHaveLength(1);
    expect(circuit.wires[0]).toEqual({
      src: { x: 2, y: 3 },
      dst: { x: 4, y: 5 },
      kind: 'negative',
    });
  });

  it('bounds が正しく計算される', () => {
    const input: WasmCircuitInput = {
      wires: [
        { src: [0, 0], dst: [3, 1], kind: 'positive' },
        { src: [1, 2], dst: [2, 0], kind: 'negative' },
      ],
    };
    const circuit = parseCircuit(input);
    expect(circuit.bounds).toEqual({ minX: 0, maxX: 3, minY: 0, maxY: 2 });
  });

  it('ワイヤが空の場合はセルも空でboundsはデフォルト値', () => {
    const input: WasmCircuitInput = { wires: [] };
    const circuit = parseCircuit(input);
    expect(circuit.cells).toHaveLength(0);
    expect(circuit.wires).toHaveLength(0);
    expect(circuit.bounds).toEqual({ minX: 0, maxX: 0, minY: 0, maxY: 0 });
  });

  it('負の座標も正しく扱われる', () => {
    const input: WasmCircuitInput = {
      wires: [{ src: [-1, -2], dst: [1, 2], kind: 'positive' }],
    };
    const circuit = parseCircuit(input);
    expect(circuit.bounds).toEqual({ minX: -1, maxX: 1, minY: -2, maxY: 2 });
  });

  it('モジュールを含む回路のパース: モジュールポートがセルとして含まれる', () => {
    const input: WasmCircuitInput = {
      wires: [],
      modules: [
        {
          type: 'sub',
          sub_circuit: 'inverter',
          input: [
            [0, 0],
            [0, 1],
          ],
          output: [
            [1, 0],
            [1, 1],
          ],
        },
      ],
    };
    const circuit = parseCircuit(input);
    expect(circuit.cells).toHaveLength(4);
    expect(circuit.cells).toEqual(
      expect.arrayContaining([
        { x: 0, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
      ])
    );
  });

  it('モジュールポートの座標が ModuleRect に正しく格納される', () => {
    const input: WasmCircuitInput = {
      wires: [],
      modules: [
        {
          type: 'sub',
          sub_circuit: 'nand',
          input: [
            [2, 3],
            [2, 4],
          ],
          output: [[3, 3]],
        },
      ],
    };
    const circuit = parseCircuit(input);
    expect(circuit.modules).toHaveLength(1);
    expect(circuit.modules[0]).toEqual({
      subCircuit: 'nand',
      inputPorts: [
        { x: 2, y: 3 },
        { x: 2, y: 4 },
      ],
      outputPorts: [{ x: 3, y: 3 }],
    });
  });

  it('bounds がモジュールポートを含む', () => {
    const input: WasmCircuitInput = {
      wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      modules: [
        {
          type: 'sub',
          sub_circuit: 'inverter',
          input: [[5, 5]],
          output: [[6, 6]],
        },
      ],
    };
    const circuit = parseCircuit(input);
    expect(circuit.bounds).toEqual({ minX: 0, maxX: 6, minY: 0, maxY: 6 });
  });

  it('ワイヤもモジュールもない場合 modules は空配列', () => {
    const input: WasmCircuitInput = { wires: [] };
    const circuit = parseCircuit(input);
    expect(circuit.modules).toEqual([]);
  });

  it('sub_circuit が undefined のモジュールは空文字列になる', () => {
    const input: WasmCircuitInput = {
      wires: [],
      modules: [
        {
          type: 'sub',
          sub_circuit: undefined,
          input: [[0, 0]],
          output: [[1, 0]],
        },
      ],
    };
    const circuit = parseCircuit(input);
    expect(circuit.modules[0].subCircuit).toBe('');
  });

  it('subPorts を渡すとポート端子セルが cells/bounds にマージされ subPorts が付与される', () => {
    const subPorts = {
      inputPorts: [{ x: 0, y: 0 }],
      outputPorts: [{ x: 4, y: 2 }],
    };
    const circuit = parseCircuit(
      { wires: [{ src: [1, 0], dst: [2, 0], kind: 'positive' }] },
      subPorts
    );
    expect(circuit.cells).toHaveLength(4);
    expect(circuit.bounds).toEqual({ minX: 0, maxX: 4, minY: 0, maxY: 2 });
    expect(circuit.subPorts).toEqual(subPorts);
  });

  it('subPorts を渡さない場合 subPorts は付与されない', () => {
    const circuit = parseCircuit({ wires: [] });
    expect(circuit.subPorts).toBeUndefined();
  });
});
