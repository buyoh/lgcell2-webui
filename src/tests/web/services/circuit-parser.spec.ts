import { describe, it, expect } from 'vitest';
import { parseCircuit } from '../../../web/services/circuitParser';
import type { CircuitJson } from 'lgcell2-core';

describe('parseCircuit', () => {
  it('ワイヤの端点からセルを抽出する', () => {
    const input: CircuitJson = {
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
    const input: CircuitJson = {
      wires: [
        { src: [0, 0], dst: [1, 0], kind: 'positive' },
        { src: [1, 0], dst: [0, 0], kind: 'negative' },
      ],
    };
    const circuit = parseCircuit(input);
    expect(circuit.cells).toHaveLength(2);
  });

  it('ワイヤ情報が正しくパースされる', () => {
    const input: CircuitJson = {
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
    const input: CircuitJson = {
      wires: [
        { src: [0, 0], dst: [3, 1], kind: 'positive' },
        { src: [1, 2], dst: [2, 0], kind: 'negative' },
      ],
    };
    const circuit = parseCircuit(input);
    expect(circuit.bounds).toEqual({ minX: 0, maxX: 3, minY: 0, maxY: 2 });
  });

  it('ワイヤが空の場合はセルも空でboundsはデフォルト値', () => {
    const input: CircuitJson = { wires: [] };
    const circuit = parseCircuit(input);
    expect(circuit.cells).toHaveLength(0);
    expect(circuit.wires).toHaveLength(0);
    expect(circuit.bounds).toEqual({ minX: 0, maxX: 0, minY: 0, maxY: 0 });
  });

  it('負の座標も正しく扱われる', () => {
    const input: CircuitJson = {
      wires: [{ src: [-1, -2], dst: [1, 2], kind: 'positive' }],
    };
    const circuit = parseCircuit(input);
    expect(circuit.bounds).toEqual({ minX: -1, maxX: 1, minY: -2, maxY: 2 });
  });

  it('モジュールを含む回路のパース: モジュールポートがセルとして含まれる', () => {
    const input: CircuitJson = {
      wires: [],
      modules: [
        {
          def: 'inverter',
          in: [
            [0, 0],
            [0, 1],
          ],
          out: [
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

  it('モジュールポートの座標・名前・箱が ModuleView に格納される', () => {
    const input: CircuitJson = {
      wires: [],
      modules: [
        {
          def: 'nand',
          in: [
            [2, 3],
            [2, 4],
          ],
          out: [[3, 3]],
        },
      ],
    };
    const circuit = parseCircuit(input);
    expect(circuit.modules).toHaveLength(1);
    expect(circuit.modules[0]).toEqual({
      index: 0,
      def: 'nand',
      name: null,
      inputPorts: [
        { x: 2, y: 3 },
        { x: 2, y: 4 },
      ],
      outputPorts: [{ x: 3, y: 3 }],
      box: { minX: 2, maxX: 3, minY: 3, maxY: 4 },
    });
  });

  it('bounds がモジュールポートを含む', () => {
    const input: CircuitJson = {
      wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      modules: [
        {
          def: 'inverter',
          in: [[5, 5]],
          out: [[6, 6]],
        },
      ],
    };
    const circuit = parseCircuit(input);
    expect(circuit.bounds).toEqual({ minX: 0, maxX: 6, minY: 0, maxY: 6 });
  });

  it('ワイヤもモジュールもない場合 modules は空配列', () => {
    const input: CircuitJson = { wires: [] };
    const circuit = parseCircuit(input);
    expect(circuit.modules).toEqual([]);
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

  it('ワイヤのない UI パーツ・generator のセルを cells に入れ、UI パーツを parts に集める', () => {
    const circuit = parseCircuit({
      wires: [],
      components: [
        { type: 'toggle_btn', target: [1, 2] },
        { type: 'cell_light', target: [3, 4] },
        { type: 'generator', target: [5, 6], pattern: '1' },
      ],
    });
    expect(circuit.cells).toEqual(
      expect.arrayContaining([
        { x: 1, y: 2 },
        { x: 3, y: 4 },
        { x: 5, y: 6 },
      ])
    );
    expect(circuit.parts).toEqual([
      { kind: 'toggle_btn', pos: { x: 1, y: 2 } },
      { kind: 'cell_light', pos: { x: 3, y: 4 } },
    ]);
  });

  it('instance 付きの tester の target（インスタンスのローカル座標）はセルにしない', () => {
    const circuit = parseCircuit({
      wires: [],
      components: [
        { type: 'tester', target: [7, 7], expected: '1', instance: 'a0' },
        { type: 'tester', target: [8, 8], expected: '1' },
      ],
    });
    expect(circuit.cells).toEqual([{ x: 8, y: 8 }]);
  });
});
