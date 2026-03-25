import { parseCircuit } from '../../web/services/circuitParser';
import type { WasmCircuitInput } from '../../web/libs/lgcell2-core/lgcell2_core';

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
});
