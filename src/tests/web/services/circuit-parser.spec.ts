import { describe, it, expect } from 'vitest';
import { parseCircuit } from '../../../web/services/circuitParser';
import type { CircuitJson } from 'lgcell2-core';

describe('parseCircuit', () => {
  it('ワイヤの端点からセルを抽出する', () => {
    const input: CircuitJson = {
      wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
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
        { s: [0, 0], d: [1, 0], k: 'p' },
        { s: [1, 0], d: [0, 0], k: 'n' },
      ],
    };
    const circuit = parseCircuit(input);
    expect(circuit.cells).toHaveLength(2);
  });

  it('ワイヤ情報が正しくパースされる', () => {
    const input: CircuitJson = {
      wires: [{ s: [2, 3], d: [4, 5], k: 'n' }],
    };
    const circuit = parseCircuit(input);
    expect(circuit.wires).toHaveLength(1);
    expect(circuit.wires[0]).toEqual({
      src: { x: 2, y: 3 },
      dst: { x: 4, y: 5 },
      kind: 'n',
    });
  });

  it('bounds が正しく計算される', () => {
    const input: CircuitJson = {
      wires: [
        { s: [0, 0], d: [3, 1], k: 'p' },
        { s: [1, 2], d: [2, 0], k: 'n' },
      ],
    };
    const circuit = parseCircuit(input);
    expect(circuit.bounds).toEqual({ minX: 0, maxX: 3, minY: 0, maxY: 2 });
  });

  it('空の回路はセル・ワイヤ・モジュールが空で、bounds はデフォルト値、subPorts なし', () => {
    const circuit = parseCircuit({ wires: [] });
    expect(circuit.cells).toHaveLength(0);
    expect(circuit.wires).toHaveLength(0);
    expect(circuit.modules).toEqual([]);
    expect(circuit.bounds).toEqual({ minX: 0, maxX: 0, minY: 0, maxY: 0 });
    expect(circuit.subPorts).toBeUndefined();
  });

  it('負の座標も正しく扱われる', () => {
    const input: CircuitJson = {
      wires: [{ s: [-1, -2], d: [1, 2], k: 'p' }],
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
      wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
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

  it('subPorts を渡すとポート端子セルが cells/bounds にマージされ subPorts が付与される', () => {
    const subPorts = {
      inputPorts: [{ x: 0, y: 0 }],
      outputPorts: [{ x: 4, y: 2 }],
    };
    const circuit = parseCircuit(
      { wires: [{ s: [1, 0], d: [2, 0], k: 'p' }] },
      subPorts
    );
    expect(circuit.cells).toHaveLength(4);
    expect(circuit.bounds).toEqual({ minX: 0, maxX: 4, minY: 0, maxY: 2 });
    expect(circuit.subPorts).toEqual(subPorts);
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

  it('cell_color3_light は R・G・B の 3 端子がセルになり、右下のマスはならない（R しかセルにしなかったバグの再現）', () => {
    const circuit = parseCircuit({
      wires: [],
      components: [{ type: 'cell_color3_light', target: [2, 3] }],
    });
    expect(circuit.cells).toHaveLength(3);
    expect(circuit.cells).toEqual(
      expect.arrayContaining([
        { x: 2, y: 3 },
        { x: 3, y: 3 },
        { x: 2, y: 4 },
      ])
    );
    expect(circuit.cells).not.toContainEqual({ x: 3, y: 4 });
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
    // instance 付きの tester は目印にもしない（インスタンスタブで描く）
    expect(circuit.markers).toEqual([
      { kind: 'tester', pos: { x: 8, y: 8 }, expected: '1', loop: false },
    ]);
  });

  it('UI パーツ以外の 5 種類は markers に入り、parts に入らない（描かれなかったバグの再現）', () => {
    const circuit = parseCircuit({
      wires: [],
      components: [
        { type: 'generator', target: [0, 0], pattern: '01', loop: true },
        { type: 'tester', target: [1, 0], expected: '1x' },
        { type: 'toggle_btn', target: [2, 0] },
        { type: 'rand_in', target: [3, 0] },
        { type: 'clock', target: [4, 0], interval: '1/2' },
        { type: 'cell_color3_light', target: [5, 0] },
        { type: 'cell_light', target: [8, 0] },
      ],
    });
    expect(circuit.markers).toEqual([
      { kind: 'generator', pos: { x: 0, y: 0 }, pattern: '01', loop: true },
      { kind: 'tester', pos: { x: 1, y: 0 }, expected: '1x', loop: false },
      { kind: 'rand_in', pos: { x: 3, y: 0 } },
      { kind: 'clock', pos: { x: 4, y: 0 }, interval: '1/2' },
      { kind: 'cell_color3_light', pos: { x: 5, y: 0 } },
    ]);
    expect(circuit.parts).toEqual([
      { kind: 'toggle_btn', pos: { x: 2, y: 0 } },
      { kind: 'cell_light', pos: { x: 8, y: 0 } },
    ]);
  });
});
