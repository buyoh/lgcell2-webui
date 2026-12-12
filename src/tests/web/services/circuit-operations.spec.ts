import { describe, it, expect } from 'vitest';
import type { WasmCircuitInput } from '../../../web/libs/lgcell2-core/lgcell2_core';
import {
  addWire,
  removeWire,
  collectSelectedWires,
  collectRelatedWires,
  copySelection,
  pasteSelection,
  deleteSelectedWires,
  deleteRelatedWires,
  computeModulePorts,
  validateModulePlacement,
  addModule,
} from '../../../web/services/circuitOperations';

// --- テストデータ ---

const emptyCircuit: WasmCircuitInput = { wires: [] };

/** セルA(0,0)->B(1,0), B(1,0)->C(2,0), A(0,0)->D(0,1) の回路 */
const threeWireCircuit: WasmCircuitInput = {
  wires: [
    { src: [0, 0], dst: [1, 0], kind: 'positive' },
    { src: [1, 0], dst: [2, 0], kind: 'negative' },
    { src: [0, 0], dst: [0, 1], kind: 'positive' },
  ],
};

// --- 既存関数のテスト（移行確認） ---

describe('addWire', () => {
  it('新しいワイヤを追加する', () => {
    const result = addWire(
      emptyCircuit,
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      'positive'
    );
    expect(result).not.toBeNull();
    expect(result!.wires).toHaveLength(1);
    expect(result!.wires[0]).toEqual({
      src: [0, 0],
      dst: [1, 0],
      kind: 'positive',
    });
  });

  it('同一 src/dst/kind が存在する場合は null を返す', () => {
    const circuit: WasmCircuitInput = {
      wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
    };
    const result = addWire(circuit, { x: 0, y: 0 }, { x: 1, y: 0 }, 'positive');
    expect(result).toBeNull();
  });

  it('同一 src/dst でも kind が異なれば追加できる', () => {
    const circuit: WasmCircuitInput = {
      wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
    };
    const result = addWire(circuit, { x: 0, y: 0 }, { x: 1, y: 0 }, 'negative');
    expect(result).not.toBeNull();
    expect(result!.wires).toHaveLength(2);
  });
});

describe('removeWire', () => {
  it('既存のワイヤを削除する', () => {
    const circuit: WasmCircuitInput = {
      wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
    };
    const result = removeWire(circuit, { x: 0, y: 0 }, { x: 1, y: 0 });
    expect(result).not.toBeNull();
    expect(result!.wires).toHaveLength(0);
  });

  it('対象のワイヤが存在しない場合は null を返す', () => {
    const result = removeWire(emptyCircuit, { x: 0, y: 0 }, { x: 1, y: 0 });
    expect(result).toBeNull();
  });

  it('kind にかかわらず src/dst が一致するワイヤをすべて削除する', () => {
    const circuit: WasmCircuitInput = {
      wires: [
        { src: [0, 0], dst: [1, 0], kind: 'positive' },
        { src: [0, 0], dst: [1, 0], kind: 'negative' },
      ],
    };
    const result = removeWire(circuit, { x: 0, y: 0 }, { x: 1, y: 0 });
    expect(result).not.toBeNull();
    expect(result!.wires).toHaveLength(0);
  });
});

// --- collectSelectedWires ---

describe('collectSelectedWires', () => {
  it('両端点が選択セルのワイヤのみ返す', () => {
    const selected = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ];
    const result = collectSelectedWires(threeWireCircuit, selected);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ src: [0, 0], dst: [1, 0], kind: 'positive' });
  });

  it('片方のみ選択の場合は含まない', () => {
    const selected = [{ x: 0, y: 0 }];
    const result = collectSelectedWires(threeWireCircuit, selected);
    expect(result).toHaveLength(0);
  });

  it('選択セルがない場合は空配列', () => {
    const result = collectSelectedWires(threeWireCircuit, []);
    expect(result).toHaveLength(0);
  });

  it('3セル選択で2本のワイヤが対象になる', () => {
    const selected = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ];
    const result = collectSelectedWires(threeWireCircuit, selected);
    expect(result).toHaveLength(2);
  });
});

// --- collectRelatedWires ---

describe('collectRelatedWires', () => {
  it('どちらかの端点が選択セルのワイヤを返す', () => {
    const selected = [{ x: 1, y: 0 }];
    const result = collectRelatedWires(threeWireCircuit, selected);
    // (0,0)->(1,0) と (1,0)->(2,0) の2本
    expect(result).toHaveLength(2);
  });

  it('両端とも非選択の場合は含まない', () => {
    const selected = [{ x: 5, y: 5 }];
    const result = collectRelatedWires(threeWireCircuit, selected);
    expect(result).toHaveLength(0);
  });

  it('選択セルがない場合は空配列', () => {
    const result = collectRelatedWires(threeWireCircuit, []);
    expect(result).toHaveLength(0);
  });
});

// --- copySelection ---

describe('copySelection', () => {
  it('座標が左上基準で正規化される', () => {
    const selected = [
      { x: 3, y: 5 },
      { x: 4, y: 5 },
    ];
    const circuit: WasmCircuitInput = {
      wires: [{ src: [3, 5], dst: [4, 5], kind: 'positive' }],
    };
    const result = copySelection(circuit, selected);
    expect(result.cells).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
    expect(result.wires).toEqual([
      { src: [0, 0], dst: [1, 0], kind: 'positive' },
    ]);
  });

  it('選択ワイヤのみがコピーされる', () => {
    const selected = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ];
    // threeWireCircuit には (0,0)->(0,1) もあるが、(0,1)は未選択なのでコピーされない
    const result = copySelection(threeWireCircuit, selected);
    expect(result.wires).toHaveLength(1);
    expect(result.wires[0].kind).toBe('positive');
  });

  it('空の選択でも空の ClipboardData を返す', () => {
    const result = copySelection(threeWireCircuit, []);
    expect(result.cells).toEqual([]);
    expect(result.wires).toEqual([]);
  });
});

// --- pasteSelection ---

describe('pasteSelection', () => {
  const clipboard = {
    cells: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ],
    wires: [
      {
        src: [0, 0] as [number, number],
        dst: [1, 0] as [number, number],
        kind: 'positive' as const,
      },
    ],
  };

  it('空の回路へのペースト → 成功', () => {
    const result = pasteSelection(emptyCircuit, clipboard, { x: 0, y: 0 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.circuitInput.wires).toHaveLength(1);
      expect(result.circuitInput.wires[0]).toEqual({
        src: [0, 0],
        dst: [1, 0],
        kind: 'positive',
      });
    }
  });

  it('既存セルと重複しない位置へのペースト → 成功', () => {
    const result = pasteSelection(threeWireCircuit, clipboard, {
      x: 10,
      y: 10,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.circuitInput.wires).toHaveLength(
        threeWireCircuit.wires.length + 1
      );
      const last =
        result.circuitInput.wires[result.circuitInput.wires.length - 1];
      expect(last).toEqual({ src: [10, 10], dst: [11, 10], kind: 'positive' });
    }
  });

  it('既存セルと重複する位置へのペースト → 失敗、conflictingCells を返す', () => {
    // threeWireCircuit のセル (0,0) と重複
    const result = pasteSelection(threeWireCircuit, clipboard, { x: 0, y: 0 });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.conflictingCells.length).toBeGreaterThan(0);
      expect(result.conflictingCells).toContainEqual({ x: 0, y: 0 });
    }
  });

  it('オフセットを適用してペーストする', () => {
    const result = pasteSelection(emptyCircuit, clipboard, { x: 5, y: 3 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.circuitInput.wires[0]).toEqual({
        src: [5, 3],
        dst: [6, 3],
        kind: 'positive',
      });
    }
  });
});

// --- deleteSelectedWires ---

describe('deleteSelectedWires', () => {
  it('両端点が選択のワイヤのみ削除', () => {
    const selected = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ];
    const result = deleteSelectedWires(threeWireCircuit, selected);
    expect(result).not.toBeNull();
    // (0,0)->(1,0) が削除され、残り2本
    expect(result!.wires).toHaveLength(2);
    expect(
      result!.wires.every(
        (w) =>
          !(
            w.src[0] === 0 &&
            w.src[1] === 0 &&
            w.dst[0] === 1 &&
            w.dst[1] === 0
          )
      )
    ).toBe(true);
  });

  it('対象なしの場合 null を返す', () => {
    const selected = [{ x: 5, y: 5 }];
    const result = deleteSelectedWires(threeWireCircuit, selected);
    expect(result).toBeNull();
  });

  it('選択セルが空の場合 null を返す', () => {
    const result = deleteSelectedWires(threeWireCircuit, []);
    expect(result).toBeNull();
  });
});

// --- deleteRelatedWires ---

describe('deleteRelatedWires', () => {
  it('端点のどちらかが選択のワイヤを削除', () => {
    const selected = [{ x: 1, y: 0 }];
    const result = deleteRelatedWires(threeWireCircuit, selected);
    expect(result).not.toBeNull();
    // (0,0)->(1,0) と (1,0)->(2,0) が削除され、残り1本 (0,0)->(0,1)
    expect(result!.wires).toHaveLength(1);
    expect(result!.wires[0]).toEqual({
      src: [0, 0],
      dst: [0, 1],
      kind: 'positive',
    });
  });

  it('対象なしの場合 null を返す', () => {
    const selected = [{ x: 5, y: 5 }];
    const result = deleteRelatedWires(threeWireCircuit, selected);
    expect(result).toBeNull();
  });

  it('選択セルが空の場合 null を返す', () => {
    const result = deleteRelatedWires(threeWireCircuit, []);
    expect(result).toBeNull();
  });

  it('全セル選択で全ワイヤを削除', () => {
    const selected = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 1 },
    ];
    const result = deleteRelatedWires(threeWireCircuit, selected);
    expect(result).not.toBeNull();
    expect(result!.wires).toHaveLength(0);
  });
});

// --- computeModulePorts ---

describe('computeModulePorts', () => {
  it('入出力ポートの座標が正しく算出される', () => {
    const subCircuit = {
      wires: [],
      sub_input: [
        [0, 0],
        [0, 1],
      ] as [number, number][],
      sub_output: [
        [1, 0],
        [1, 1],
        [1, 2],
      ] as [number, number][],
    };
    const result = computeModulePorts(subCircuit, { x: 3, y: 5 });
    expect(result.input).toEqual([
      [3, 5],
      [3, 6],
    ]);
    expect(result.output).toEqual([
      [4, 5],
      [4, 6],
      [4, 7],
    ]);
    // occupiedCells は 2 × max(2,3) = 6 セル
    expect(result.occupiedCells).toHaveLength(6);
    expect(result.occupiedCells).toEqual([
      [3, 5],
      [4, 5],
      [3, 6],
      [4, 6],
      [3, 7],
      [4, 7],
    ]);
  });

  it('入力のみのサブ回路', () => {
    const subCircuit = {
      wires: [],
      sub_input: [[0, 0]] as [number, number][],
      sub_output: [] as [number, number][],
    };
    const result = computeModulePorts(subCircuit, { x: 0, y: 0 });
    expect(result.input).toEqual([[0, 0]]);
    expect(result.output).toEqual([]);
  });

  it('出力のみのサブ回路', () => {
    const subCircuit = {
      wires: [],
      sub_input: [] as [number, number][],
      sub_output: [[1, 0]] as [number, number][],
    };
    const result = computeModulePorts(subCircuit, { x: 2, y: 3 });
    expect(result.input).toEqual([]);
    expect(result.output).toEqual([[3, 3]]);
  });
});

// --- validateModulePlacement ---

describe('validateModulePlacement', () => {
  const subWithPorts = {
    wires: [],
    sub_input: [[0, 0]] as [number, number][],
    sub_output: [[1, 0]] as [number, number][],
  };

  const subNoPorts = {
    wires: [],
    sub_input: [] as [number, number][],
    sub_output: [] as [number, number][],
  };

  it('ポートなしサブ回路はエラー', () => {
    const result = validateModulePlacement(emptyCircuit, subNoPorts, {
      x: 0,
      y: 0,
    });
    expect(result).toBe('サブ回路にポートが定義されていません');
  });

  it('既存モジュールとの重複を検出', () => {
    const circuit: WasmCircuitInput = {
      wires: [],
      modules: [
        {
          type: 'sub',
          sub_circuit: 'other',
          input: [[0, 0]],
          output: [[1, 0]],
        },
      ],
    };
    const result = validateModulePlacement(circuit, subWithPorts, {
      x: 0,
      y: 0,
    });
    expect(result).toBe('他のモジュールと重複しています');
  });

  it('出力ポートへの入力ワイヤを検出', () => {
    const circuit: WasmCircuitInput = {
      wires: [{ src: [5, 5], dst: [1, 0], kind: 'positive' }],
    };
    const result = validateModulePlacement(circuit, subWithPorts, {
      x: 0,
      y: 0,
    });
    expect(result).toBe('出力ポートに入力ワイヤが接続されています');
  });

  it('有効な配置は null を返す', () => {
    const result = validateModulePlacement(emptyCircuit, subWithPorts, {
      x: 0,
      y: 0,
    });
    expect(result).toBeNull();
  });

  it('ワイヤ端点が占有領域にある場合はエラー', () => {
    const circuit: WasmCircuitInput = {
      wires: [{ src: [0, 0], dst: [3, 3], kind: 'positive' }],
    };
    // subWithPorts: input=1, output=1 → occupiedCells includes (0,0),(1,0)
    const result = validateModulePlacement(circuit, subWithPorts, {
      x: 0,
      y: 0,
    });
    expect(result).toBe('既存のワイヤと重複しています');
  });

  it('重複しない位置への配置は有効', () => {
    const circuit: WasmCircuitInput = {
      wires: [],
      modules: [
        {
          type: 'sub',
          sub_circuit: 'other',
          input: [[0, 0]],
          output: [[1, 0]],
        },
      ],
    };
    const result = validateModulePlacement(circuit, subWithPorts, {
      x: 5,
      y: 5,
    });
    expect(result).toBeNull();
  });
});

// --- addModule ---

describe('addModule', () => {
  it('正常な配置でモジュールが追加される', () => {
    const subCircuit = {
      wires: [],
      sub_input: [[0, 0]] as [number, number][],
      sub_output: [[1, 0]] as [number, number][],
    };
    const result = addModule(emptyCircuit, 'inverter', subCircuit, {
      x: 3,
      y: 2,
    });
    expect(result.modules).toHaveLength(1);
    expect(result.modules![0]).toEqual({
      type: 'sub',
      sub_circuit: 'inverter',
      input: [[3, 2]],
      output: [[4, 2]],
    });
  });

  it('既存モジュールがある回路に追加できる', () => {
    const circuit: WasmCircuitInput = {
      wires: [],
      modules: [
        {
          type: 'sub',
          sub_circuit: 'other',
          input: [[0, 0]],
          output: [[1, 0]],
        },
      ],
    };
    const subCircuit = {
      wires: [],
      sub_input: [[0, 0]] as [number, number][],
      sub_output: [[1, 0]] as [number, number][],
    };
    const result = addModule(circuit, 'inverter', subCircuit, { x: 5, y: 5 });
    expect(result.modules).toHaveLength(2);
  });

  it('元の回路のワイヤが保持される', () => {
    const subCircuit = {
      wires: [],
      sub_input: [[0, 0]] as [number, number][],
      sub_output: [[1, 0]] as [number, number][],
    };
    const result = addModule(threeWireCircuit, 'inverter', subCircuit, {
      x: 10,
      y: 10,
    });
    expect(result.wires).toEqual(threeWireCircuit.wires);
  });
});
