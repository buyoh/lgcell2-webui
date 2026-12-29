import { assert, describe, it, expect } from 'vitest';
import type { CircuitJson, ComponentJson } from 'lgcell2-core';
import {
  addWire,
  removeWire,
  collectSelectedWires,
  collectRelatedWires,
  copySelection,
  planPaste,
  applyPaste,
  deleteSelectedWires,
  deleteRelatedWires,
  validateModulePlacement,
  addModule,
  validateWireAddition,
  checkModuleEdit,
  moveModule,
  movedPorts,
  reshapeModule,
  removeModule,
  renameModule,
  sharedCellsOf,
} from '../../../web/services/circuitOperations';

const emptyCircuit: CircuitJson = { wires: [] };

/** セルA(0,0)->B(1,0), B(1,0)->C(2,0), A(0,0)->D(0,1) の回路 */
const threeWireCircuit: CircuitJson = {
  wires: [
    { s: [0, 0], d: [1, 0], k: 'p' },
    { s: [1, 0], d: [2, 0], k: 'n' },
    { s: [0, 0], d: [0, 1], k: 'p' },
  ],
};

describe('addWire', () => {
  it('新しいワイヤを追加する', () => {
    const result = addWire(emptyCircuit, { x: 0, y: 0 }, { x: 1, y: 0 }, 'p');
    expect(result).not.toBeNull();
    expect(result!.wires).toHaveLength(1);
    expect(result!.wires[0]).toEqual({
      s: [0, 0],
      d: [1, 0],
      k: 'p',
    });
  });

  it('同一 src/dst/kind が存在する場合は null を返す', () => {
    const circuit: CircuitJson = {
      wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
    };
    const result = addWire(circuit, { x: 0, y: 0 }, { x: 1, y: 0 }, 'p');
    expect(result).toBeNull();
  });

  it('同一 src/dst でも kind が異なれば追加できる', () => {
    const circuit: CircuitJson = {
      wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
    };
    const result = addWire(circuit, { x: 0, y: 0 }, { x: 1, y: 0 }, 'n');
    expect(result).not.toBeNull();
    expect(result!.wires).toHaveLength(2);
  });
});

describe('removeWire', () => {
  it('既存のワイヤを削除する', () => {
    const circuit: CircuitJson = {
      wires: [{ s: [0, 0], d: [1, 0], k: 'p' }],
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
    const circuit: CircuitJson = {
      wires: [
        { s: [0, 0], d: [1, 0], k: 'p' },
        { s: [0, 0], d: [1, 0], k: 'n' },
      ],
    };
    const result = removeWire(circuit, { x: 0, y: 0 }, { x: 1, y: 0 });
    expect(result).not.toBeNull();
    expect(result!.wires).toHaveLength(0);
  });
});

describe('validateWireAddition', () => {
  const circuit: CircuitJson = {
    wires: [],
    components: [
      { type: 'push_btn', target: [1, 0] },
      { type: 'generator', target: [2, 0], pattern: '1' },
      { type: 'cell_light', target: [3, 0] },
      { type: 'rand_in', target: [4, 0] },
      { type: 'clock', target: [5, 0], interval: '1' },
      // 端子 (10, 10)・(11, 10)・(10, 11)、右下 (11, 11)
      { type: 'cell_color3_light', target: [10, 10] },
    ],
  };
  const src = { x: 0, y: 0 };

  it('ボタン・generator のセルを dst にするワイヤは拒否する', () => {
    for (const x of [1, 2]) {
      expect(validateWireAddition(circuit, src, { x, y: 0 })).toBe(
        '入力コンポーネントのセルにはワイヤを入力できません'
      );
    }
  });

  it('rand_in / clock のセルを dst にするワイヤは拒否する（入力コンポーネントとして扱っていなかったバグの再現）', () => {
    for (const x of [4, 5]) {
      expect(validateWireAddition(circuit, src, { x, y: 0 })).toBe(
        '入力コンポーネントのセルにはワイヤを入力できません'
      );
    }
  });

  it('cell_color3_light の右下のマスを始点・終点にするワイヤは拒否する（右下のマスを見ていなかったバグの再現）', () => {
    const blank = { x: 11, y: 11 };
    expect(validateWireAddition(circuit, src, blank)).toBe(
      'カラーライトの右下のマスにはセルを置けません'
    );
    expect(validateWireAddition(circuit, blank, src)).toBe(
      'カラーライトの右下のマスにはセルを置けません'
    );
  });

  it('ライトのセル・cell_color3_light の端子・コンポーネントのないセルへのワイヤは許可する', () => {
    expect(validateWireAddition(circuit, src, { x: 3, y: 0 })).toBeNull();
    expect(validateWireAddition(circuit, src, { x: 11, y: 10 })).toBeNull();
    expect(validateWireAddition(circuit, src, { x: 9, y: 9 })).toBeNull();
  });
});

describe('collectSelectedWires', () => {
  it('両端点が選択セルのワイヤのみ返す', () => {
    const selected = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ];
    const result = collectSelectedWires(threeWireCircuit, selected);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ s: [0, 0], d: [1, 0], k: 'p' });
  });

  it('片方のみ選択の場合は含まない', () => {
    const selected = [{ x: 0, y: 0 }];
    const result = collectSelectedWires(threeWireCircuit, selected);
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

describe('collectRelatedWires', () => {
  it('どちらかの端点が選択セルのワイヤを返す', () => {
    const selected = [{ x: 1, y: 0 }];
    const result = collectRelatedWires(threeWireCircuit, selected);
    expect(result).toEqual(threeWireCircuit.wires.slice(0, 2));
  });

  it('両端とも非選択の場合は含まない', () => {
    const selected = [{ x: 5, y: 5 }];
    const result = collectRelatedWires(threeWireCircuit, selected);
    expect(result).toHaveLength(0);
  });
});

describe('copySelection', () => {
  it('座標が左上基準で正規化される', () => {
    const selected = [
      { x: 3, y: 5 },
      { x: 4, y: 5 },
    ];
    const circuit: CircuitJson = {
      wires: [{ s: [3, 5], d: [4, 5], k: 'p' }],
    };
    const result = copySelection(circuit, selected);
    expect(result.cells).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
    expect(result.wires).toEqual([{ s: [0, 0], d: [1, 0], k: 'p' }]);
  });

  it('選択ワイヤのみがコピーされる', () => {
    const selected = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ];
    // threeWireCircuit には (0,0)->(0,1) もあるが、(0,1)は未選択なのでコピーされない
    const result = copySelection(threeWireCircuit, selected);
    expect(result.wires).toHaveLength(1);
    expect(result.wires[0].k).toBe('p');
  });

  it('空の選択でも空の ClipboardData を返す', () => {
    const result = copySelection(threeWireCircuit, []);
    expect(result.cells).toEqual([]);
    expect(result.wires).toEqual([]);
  });

  it('ワイヤのない選択セルは cells に入らず、左上はワイヤの端点から求める（存在しないセルを貼っていたバグの再現）', () => {
    const circuit: CircuitJson = {
      wires: [{ s: [3, 5], d: [4, 5], k: 'p' }],
    };
    // (1, 1) はワイヤのないセル。旧実装では cells に入り、左上が (1, 1) になっていた
    const result = copySelection(circuit, [
      { x: 1, y: 1 },
      { x: 3, y: 5 },
      { x: 4, y: 5 },
    ]);
    expect(result.cells).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
    expect(result.wires).toEqual([{ s: [0, 0], d: [1, 0], k: 'p' }]);
  });

  it('コピーするワイヤがなければ空の ClipboardData を返す', () => {
    const result = copySelection(threeWireCircuit, [{ x: 2, y: 0 }]);
    expect(result).toEqual({ cells: [], wires: [] });
  });
});

describe('planPaste / applyPaste', () => {
  const MAIN = { main: true } as const;
  const clipboard = {
    cells: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ],
    wires: [
      {
        s: [0, 0] as [number, number],
        d: [1, 0] as [number, number],
        k: 'p' as const,
      },
    ],
  };

  it('既存セルと重複しない位置へのペースト → 置ける。applyPaste でずれたワイヤが足される', () => {
    const plan = planPaste(threeWireCircuit, MAIN, clipboard, {
      x: 10,
      y: 10,
    });
    expect(plan.check).toEqual({ ok: true });
    expect(plan.bounds).toEqual({ minX: 10, minY: 10, maxX: 11, maxY: 10 });
    const result = applyPaste(threeWireCircuit, plan);
    expect(result.wires).toHaveLength(threeWireCircuit.wires.length + 1);
    expect(result.wires[result.wires.length - 1]).toEqual({
      s: [10, 10],
      d: [11, 10],
      k: 'p',
    });
  });

  it('既存セルと重複する位置 → 置けない。重なるセルをすべて返す', () => {
    const plan = planPaste(threeWireCircuit, MAIN, clipboard, { x: 0, y: 0 });
    assert(!plan.check.ok);
    expect(plan.check.cells).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
    expect(plan.check.reason).toBe('(0, 0) には既にセルがあります');
  });

  it('ボタンのセル（ワイヤのない UI パーツ）とは重なる', () => {
    const circuit: CircuitJson = {
      wires: [],
      components: [{ type: 'toggle_btn', target: [1, 0] }],
    };
    const plan = planPaste(circuit, MAIN, clipboard, { x: 0, y: 0 });
    assert(!plan.check.ok);
    expect(plan.check.cells).toEqual([{ x: 1, y: 0 }]);
  });

  it('cell_color3_light の G・B の端子とは重なり、右下のマスには置けない（右下のマスを見ていなかったバグの再現）', () => {
    const circuit: CircuitJson = {
      wires: [],
      components: [{ type: 'cell_color3_light', target: [0, 0] }],
    };
    // (1, 0) は G の端子（既存のセル）
    const onTerminal = planPaste(circuit, MAIN, clipboard, { x: 1, y: 0 });
    assert(!onTerminal.check.ok);
    expect(onTerminal.check.cells).toEqual([{ x: 1, y: 0 }]);
    // (1, 1) は右下のマス、(2, 1) は空き
    const onBlank = planPaste(circuit, MAIN, clipboard, { x: 1, y: 1 });
    expect(onBlank.check).toEqual({
      ok: false,
      reason: 'カラーライトの右下のマスにはセルを置けません',
      cells: [{ x: 1, y: 1 }],
    });
  });

  it('モジュールの入出力ポートとは重なる（ポートを見ていなかったバグの再現）', () => {
    const project: CircuitJson = {
      wires: [],
      modules: [{ def: 'inv', in: [[5, 0]], out: [[7, 0]] }],
      defs: { inv: { wires: [], in: [[0, 0]], out: [[2, 0]] } },
    };
    const onInput = planPaste(project, MAIN, clipboard, { x: 4, y: 0 });
    assert(!onInput.check.ok);
    expect(onInput.check.cells).toEqual([{ x: 5, y: 0 }]);
    const onOutput = planPaste(project, MAIN, clipboard, { x: 7, y: 0 });
    assert(!onOutput.check.ok);
    expect(onOutput.check.cells).toEqual([{ x: 7, y: 0 }]);
  });

  describe('定義の中', () => {
    const SUB = { main: false, id: 'sub' } as const;
    /** 入力列 (0, 0)、出力列 (5, 0) の定義 */
    const project: CircuitJson = {
      wires: [],
      defs: { sub: { wires: [], in: [[0, 0]], out: [[5, 0]] } },
    };

    it('帯の中なら置ける', () => {
      const plan = planPaste(project, SUB, clipboard, { x: 2, y: 0 });
      expect(plan.check).toEqual({ ok: true });
    });

    it('定義の入出力ポートとは重なる', () => {
      const plan = planPaste(project, SUB, clipboard, { x: 4, y: 0 });
      assert(!plan.check.ok);
      expect(plan.check.cells).toEqual([{ x: 5, y: 0 }]);
    });

    it('帯の外には置けない', () => {
      const plan = planPaste(project, SUB, clipboard, { x: 6, y: 0 });
      assert(!plan.check.ok);
      expect(plan.check.reason).toBe('(6, 0) が帯の外です');
      expect(plan.check.cells).toEqual([
        { x: 6, y: 0 },
        { x: 7, y: 0 },
      ]);
    });
  });
});

describe('deleteSelectedWires', () => {
  it('両端点が選択のワイヤのみ削除', () => {
    const selected = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ];
    const result = deleteSelectedWires(threeWireCircuit, selected);
    expect(result!.wires).toEqual(threeWireCircuit.wires.slice(1));
  });

  it('対象なしの場合 null を返す', () => {
    const selected = [{ x: 5, y: 5 }];
    const result = deleteSelectedWires(threeWireCircuit, selected);
    expect(result).toBeNull();
  });
});

describe('deleteRelatedWires', () => {
  it('端点のどちらかが選択のワイヤを削除', () => {
    const selected = [{ x: 1, y: 0 }];
    const result = deleteRelatedWires(threeWireCircuit, selected);
    expect(result!.wires).toEqual([threeWireCircuit.wires[2]]);
  });

  it('対象なしの場合 null を返す', () => {
    const selected = [{ x: 5, y: 5 }];
    const result = deleteRelatedWires(threeWireCircuit, selected);
    expect(result).toBeNull();
  });

  it('全セル選択で全ワイヤを削除', () => {
    const selected = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 1 },
    ];
    expect(deleteRelatedWires(threeWireCircuit, selected)!.wires).toEqual([]);
  });
});

describe('validateModulePlacement', () => {
  const MAIN = { main: true } as const;
  /** 1 入力 1 出力の定義 inv と、空のポートを持つ定義 */
  const defs: CircuitJson['defs'] = {
    inv: { wires: [], in: [[0, 0]], out: [[2, 0]] },
    noIn: { wires: [], in: [], out: [[2, 0]] },
    noOut: { wires: [], in: [[0, 0]], out: [] },
  };
  const ports = (inX: number, outX: number, y = 0) => ({
    in: [[inX, y]] as [number, number][],
    out: [[outX, y]] as [number, number][],
  });
  const project = (
    main: Partial<CircuitJson>,
    extraDefs = {}
  ): CircuitJson => ({
    wires: [],
    ...main,
    defs: { ...defs, ...extraDefs },
  });

  it('#1 定義がなければ拒否する', () => {
    const check = validateModulePlacement(
      project({}),
      MAIN,
      'none',
      ports(0, 1)
    );
    expect(check).toEqual({
      ok: false,
      reason: '定義 none がありません',
      cells: [],
    });
  });

  it('#2 入力か出力のどちらかが空の定義は拒否する', () => {
    for (const name of ['noIn', 'noOut']) {
      const check = validateModulePlacement(
        project({}),
        MAIN,
        name,
        ports(0, 1)
      );
      assert(!check.ok);
      expect(check.reason).toBe(
        '入力・出力ポートが両方ある定義だけを配置できます'
      );
    }
  });

  it('#3 host へ到達できる定義（自身・間接的な循環）は拒否する', () => {
    const p = project(
      {},
      {
        a: {
          wires: [],
          in: [[0, 0]],
          out: [[3, 0]],
          modules: [{ def: 'b', in: [[1, 0]], out: [[2, 0]] }],
        },
        b: { wires: [], in: [[0, 0]], out: [[3, 0]] },
      }
    );
    for (const [host, target] of [
      ['a', 'a'],
      ['b', 'a'],
    ]) {
      const check = validateModulePlacement(
        p,
        { main: false, id: host },
        target,
        ports(1, 2)
      );
      assert(!check.ok);
      expect(check.reason).toBe('循環参照になるため配置できません');
    }
  });

  it('#4 出力ポートのセルにワイヤが入っていれば拒否し、そのセルを返す', () => {
    const p = project({
      wires: [{ s: [5, 5], d: [1, 0], k: 'p' }],
    });
    const check = validateModulePlacement(p, MAIN, 'inv', ports(0, 1));
    expect(check).toEqual({
      ok: false,
      reason: '出力ポート 0 (1, 0) にワイヤが入っています',
      cells: [{ x: 1, y: 0 }],
    });
  });

  it('#5 ほかのモジュールの出力と重なれば拒否する', () => {
    const p = project({
      modules: [{ name: 'inv0', def: 'inv', in: [[0, 0]], out: [[1, 0]] }],
    });
    const check = validateModulePlacement(p, MAIN, 'inv', ports(-3, 1));
    assert(!check.ok);
    expect(check.reason).toBe(
      '出力ポート 0 (1, 0) は inv0 の出力と重なっています'
    );
    expect(check.cells).toEqual([{ x: 1, y: 0 }]);
  });

  it('#5 ignoreModuleIndex のモジュール（移動中の自分自身）は除外する', () => {
    const p = project({
      modules: [{ def: 'inv', in: [[0, 0]], out: [[1, 0]] }],
    });
    const check = validateModulePlacement(p, MAIN, 'inv', ports(0, 1), {
      ignoreModuleIndex: 0,
    });
    expect(check).toEqual({ ok: true });
  });

  it('#6 出力ポートのセルが generator・ボタンの target なら拒否する', () => {
    const components: ComponentJson[] = [
      { type: 'generator', target: [1, 0], pattern: '1' },
      { type: 'toggle_btn', target: [1, 0] },
    ];
    for (const component of components) {
      const p = project({ components: [component] });
      const check = validateModulePlacement(p, MAIN, 'inv', ports(0, 1));
      assert(!check.ok);
      expect(check.reason).toBe(
        '出力ポート 0 (1, 0) は入力コンポーネントの出力先です'
      );
    }
  });

  it('#6 出力ポートのセルが rand_in / clock の target なら拒否する（入力コンポーネントとして扱っていなかったバグの再現）', () => {
    const components: ComponentJson[] = [
      { type: 'rand_in', target: [1, 0] },
      { type: 'clock', target: [1, 0], interval: '1/2' },
    ];
    for (const component of components) {
      const p = project({ components: [component] });
      const check = validateModulePlacement(p, MAIN, 'inv', ports(0, 1));
      expect(check).toEqual({
        ok: false,
        reason: '出力ポート 0 (1, 0) は入力コンポーネントの出力先です',
        cells: [{ x: 1, y: 0 }],
      });
    }
  });

  it('入力・出力ポートが cell_color3_light の右下のマスなら拒否する（右下のマスを見ていなかったバグの再現）', () => {
    // 右下のマスは (1, 1)
    const p = project({
      components: [{ type: 'cell_color3_light', target: [0, 0] }],
    });
    for (const [inX, outX] of [
      [1, 3],
      [-1, 1],
    ]) {
      const check = validateModulePlacement(
        p,
        MAIN,
        'inv',
        ports(inX, outX, 1)
      );
      expect(check).toEqual({
        ok: false,
        reason: 'カラーライトの右下のマスにはセルを置けません',
        cells: [{ x: 1, y: 1 }],
      });
    }
    // 端子（(1, 0) は G）には置ける
    expect(validateModulePlacement(p, MAIN, 'inv', ports(1, 3))).toEqual({
      ok: true,
    });
  });

  it('#6 定義の中では、定義の components のボタンを見る', () => {
    const p = project(
      {},
      {
        host: {
          wires: [],
          in: [[0, 0]],
          out: [[5, 0]],
          components: [{ type: 'push_btn', target: [3, 1] }],
        },
      }
    );
    const check = validateModulePlacement(
      p,
      { main: false, id: 'host' },
      'inv',
      ports(2, 3, 1)
    );
    assert(!check.ok);
    expect(check.cells).toEqual([{ x: 3, y: 1 }]);
  });

  describe('定義の中の帯（#7・#8）', () => {
    // 入力列 x=0（y=0）、出力列 x=4（y=0〜1）
    const host = {
      wires: [],
      in: [[0, 0]] as [number, number][],
      out: [
        [4, 0],
        [4, 1],
      ] as [number, number][],
    };
    const p = project({}, { host });
    const HOST = { main: false, id: 'host' } as const;

    it('帯の中なら置ける', () => {
      expect(validateModulePlacement(p, HOST, 'inv', ports(1, 3))).toEqual({
        ok: true,
      });
    });

    it('#7 入力ポートが帯の外なら拒否する', () => {
      const check = validateModulePlacement(p, HOST, 'inv', ports(-1, 2));
      expect(check).toEqual({
        ok: false,
        reason: '入力ポート 0 (-1, 0) が帯の外です',
        cells: [{ x: -1, y: 0 }],
      });
    });

    it('#8 出力ポートが帯の外なら拒否する', () => {
      const check = validateModulePlacement(p, HOST, 'inv', ports(2, 5));
      assert(!check.ok);
      expect(check.reason).toBe('出力ポート 0 (5, 0) が帯の外です');
    });

    it('定義の入力を中のモジュールの入力にする重なり（同じ向き）は許可する', () => {
      expect(validateModulePlacement(p, HOST, 'inv', ports(0, 2))).toEqual({
        ok: true,
      });
    });

    it('中のモジュールの出力を定義の出力にする重なりは許可する', () => {
      expect(validateModulePlacement(p, HOST, 'inv', ports(2, 4, 1))).toEqual({
        ok: true,
      });
    });

    it('逆向きの重なり（出力ポートを定義の入力に置く）は帯の違反', () => {
      const check = validateModulePlacement(p, HOST, 'inv', {
        in: [[-2, 0]],
        out: [[0, 0]],
      });
      assert(!check.ok);
      expect(check.reason).toBe('入力ポート 0 (-2, 0) が帯の外です');
    });
  });

  describe('許可される重なり', () => {
    const existing = project({
      wires: [
        { s: [-3, 0], d: [0, 0], k: 'p' },
        { s: [1, 0], d: [5, 0], k: 'p' },
      ],
      modules: [{ def: 'inv', in: [[0, 0]], out: [[1, 0]] }],
    });

    it('入力の共有（同じセルを入力にする）', () => {
      expect(
        validateModulePlacement(existing, MAIN, 'inv', ports(0, 3))
      ).toEqual({ ok: true });
    });

    it('連鎖（既存モジュールの出力を入力にする）', () => {
      expect(
        validateModulePlacement(existing, MAIN, 'inv', ports(1, 2))
      ).toEqual({ ok: true });
    });

    it('入力ポートに入るワイヤ・出力ポートから出るワイヤ', () => {
      const p = project({
        wires: [
          { s: [-1, 0], d: [10, 0], k: 'p' },
          { s: [11, 0], d: [12, 0], k: 'p' },
        ],
      });
      expect(validateModulePlacement(p, MAIN, 'inv', ports(10, 11))).toEqual({
        ok: true,
      });
    });

    it('入力ポートとボタン・generator の重なり（入力コンポーネントがモジュールの入力を駆動する）', () => {
      const p = project({
        components: [
          { type: 'toggle_btn', target: [10, 0] },
          { type: 'generator', target: [10, 1], pattern: '1' },
        ],
      });
      expect(
        validateModulePlacement(p, MAIN, 'inv', {
          in: [[10, 0]],
          out: [[11, 0]],
        })
      ).toEqual({ ok: true });
    });

    it('出力ポートと出力コンポーネント（tester・ライト）の重なり', () => {
      const p = project({
        components: [
          { type: 'cell_light', target: [11, 0] },
          { type: 'tester', target: [11, 0], expected: '1' },
        ],
      });
      expect(validateModulePlacement(p, MAIN, 'inv', ports(10, 11))).toEqual({
        ok: true,
      });
    });

    it('箱の重なり（ポートセルが重ならなければよい）', () => {
      const p = project({
        modules: [{ def: 'inv', in: [[0, 0]], out: [[3, 0]] }],
      });
      expect(validateModulePlacement(p, MAIN, 'inv', ports(1, 2))).toEqual({
        ok: true,
      });
    });
  });
});

describe('addModule', () => {
  const ports = {
    in: [[3, 2]] as [number, number][],
    out: [[4, 2]] as [number, number][],
  };

  it('ポートと名前でモジュールが追加される（name が先頭）', () => {
    const result = addModule(emptyCircuit, 'inverter', ports, 'inverter0');
    expect(result.modules).toEqual([
      { name: 'inverter0', def: 'inverter', in: [[3, 2]], out: [[4, 2]] },
    ]);
    expect(Object.keys(result.modules![0])[0]).toBe('name');
  });

  it('名前を渡さなければ name のキーを作らない', () => {
    const result = addModule(emptyCircuit, 'inverter', ports);
    expect(Object.keys(result.modules![0])).toEqual(['def', 'in', 'out']);
  });

  it('既存モジュール・ワイヤを保つ', () => {
    const circuit: CircuitJson = {
      ...threeWireCircuit,
      modules: [{ def: 'other', in: [[0, 0]], out: [[1, 0]] }],
    };
    const result = addModule(circuit, 'inverter', ports);
    expect(result.modules).toHaveLength(2);
    expect(result.wires).toEqual(threeWireCircuit.wires);
  });
});

describe('モジュールの移動・形の変更・削除', () => {
  const MAIN = { main: true } as const;
  const defs: CircuitJson['defs'] = {
    inv: { wires: [], in: [[0, 0]], out: [[3, 0]] },
  };

  /** 幅 1 の inv0（入力 (2,0)、出力 (3,0)）。(0,0)→(2,0) と (3,0)→(5,0) のワイヤ */
  function single(): CircuitJson {
    return {
      wires: [
        { s: [0, 0], d: [2, 0], k: 'p' },
        { s: [3, 0], d: [5, 0], k: 'n' },
      ],
      modules: [{ name: 'inv0', def: 'inv', in: [[2, 0]], out: [[3, 0]] }],
      defs,
    };
  }

  it('checkModuleEdit: 入力にワイヤが入った幅 1 のモジュールを左へ 1 動かせる（追従後の本体で検査する）', () => {
    const p = single();
    const next = movedPorts(p.modules![0], { x: -1, y: 0 });
    expect(checkModuleEdit(p, MAIN, 0, next)).toEqual({ ok: true });
  });

  it('moveModule: 共有していないポートセルのワイヤは追従する', () => {
    const result = moveModule(single(), MAIN, 0, { x: 0, y: 2 });
    expect(result.modules![0]).toMatchObject({ in: [[2, 2]], out: [[3, 2]] });
    expect(result.wires).toEqual([
      { s: [0, 0], d: [2, 2], k: 'p' },
      { s: [3, 2], d: [5, 0], k: 'n' },
    ]);
  });

  it('moveModule: 連鎖・入力の共有・generator の target のセルのワイヤは追従しない', () => {
    const p: CircuitJson = {
      wires: [
        { s: [0, 0], d: [2, 0], k: 'p' },
        { s: [3, 0], d: [5, 0], k: 'p' },
        { s: [0, 1], d: [2, 1], k: 'p' },
      ],
      components: [{ type: 'generator', target: [2, 1], pattern: '1' }],
      modules: [
        { name: 'a', def: 'inv', in: [[2, 0]], out: [[3, 0]] },
        // 入力の共有（a と同じ入力）と、a の出力を入力にする連鎖
        { name: 'b', def: 'inv', in: [[2, 0]], out: [[4, 4]] },
        { name: 'c', def: 'inv', in: [[3, 0]], out: [[4, 0]] },
        // generator の target を入力にする
        { name: 'd', def: 'inv', in: [[2, 1]], out: [[3, 1]] },
      ],
      defs,
    };
    expect(sharedCellsOf(p, MAIN, 0)).toEqual(new Set(['2,0', '3,0']));
    const movedA = moveModule(p, MAIN, 0, { x: 0, y: 5 });
    expect(movedA.wires).toEqual(p.wires);
    expect(movedA.modules![0]).toMatchObject({ in: [[2, 5]], out: [[3, 5]] });
    const movedD = moveModule(p, MAIN, 3, { x: 0, y: 5 });
    expect(movedD.wires).toEqual(p.wires);
  });

  it('moveModule: 定義の入力と共有する入力ポートのセルのワイヤは追従しない', () => {
    const p: CircuitJson = {
      wires: [],
      defs: {
        ...defs,
        host: {
          wires: [{ s: [0, 0], d: [5, 0], k: 'p' }],
          in: [[0, 0]],
          out: [[9, 0]],
          modules: [{ name: 'i0', def: 'inv', in: [[0, 0]], out: [[1, 0]] }],
        },
      },
    };
    const host = { main: false, id: 'host' } as const;
    expect(sharedCellsOf(p, host, 0)).toEqual(new Set(['0,0']));
    const result = moveModule(p, host, 0, { x: 1, y: 2 });
    expect(result.defs!.host.wires).toEqual(p.defs!.host.wires);
  });

  it('checkModuleEdit: 追従で自己ループ・重複ワイヤになる移動を拒否する', () => {
    // (0,0)→(2,0) の入力ワイヤがあり、入力を (0,0) に動かすと、追従したワイヤが自己ループになる
    const p = single();
    const selfLoop = checkModuleEdit(p, MAIN, 0, {
      in: [[0, 0]],
      out: [[1, 0]],
    });
    assert(!selfLoop.ok);
    expect(selfLoop.reason).toContain('自分自身へのワイヤ');

    const dup: CircuitJson = {
      ...single(),
      wires: [
        { s: [0, 0], d: [2, 0], k: 'p' },
        { s: [0, 0], d: [2, 3], k: 'p' },
      ],
    };
    const check = checkModuleEdit(dup, MAIN, 0, {
      in: [[2, 3]],
      out: [[3, 3]],
    });
    assert(!check.ok);
    expect(check.reason).toContain('重複');
  });

  it('reshapeModule: 出力列だけを動かし、出力ポートのワイヤが追従する', () => {
    const result = reshapeModule(single(), MAIN, 0, {
      inTop: { x: 2, y: 0 },
      outTop: { x: 4, y: 1 },
    });
    expect(result.modules![0]).toMatchObject({ in: [[2, 0]], out: [[4, 1]] });
    expect(result.wires[1]).toEqual({
      s: [4, 1],
      d: [5, 0],
      k: 'n',
    });
  });

  it('removeModule: 既定ではワイヤを残し、withWires で共有していないポートのワイヤも消す', () => {
    expect(removeModule(single(), MAIN, 0).wires).toHaveLength(2);
    const result = removeModule(single(), MAIN, 0, { withWires: true });
    expect(result.modules).toEqual([]);
    expect(result.wires).toEqual([]);
  });

  it('renameModule: Main の tester の instance（old / old/...）を書き換える', () => {
    const p: CircuitJson = {
      ...single(),
      components: [
        { type: 'tester', target: [0, 0], expected: '1', instance: 'inv0' },
        { type: 'tester', target: [0, 0], expected: '1', instance: 'inv0/x' },
        { type: 'tester', target: [0, 0], expected: '1', instance: 'inv01' },
      ],
    };
    const result = renameModule(p, MAIN, 0, 'n');
    expect(result.modules![0].name).toBe('n');
    expect(
      result.components!.map((c) => c.type === 'tester' && c.instance)
    ).toEqual(['n', 'n/x', 'inv01']);
    expect(
      Object.keys(renameModule(p, MAIN, 0, null).modules![0])
    ).not.toContain('name');
  });

  describe('renameModule: 定義の中のモジュールの改名で Main の tester を追従させる（I-4）', () => {
    // Main に a・b（どちらも定義 outer）、outer の中に mid と other（どちらも定義 inner）
    const nested = (testerInstances: (string | undefined)[]): CircuitJson => ({
      wires: [],
      modules: [
        { name: 'a', def: 'outer', in: [[0, 0]], out: [[3, 0]] },
        { name: 'b', def: 'outer', in: [[0, 2]], out: [[3, 2]] },
      ],
      components: testerInstances.map(
        (instance): ComponentJson => ({
          type: 'tester',
          target: [0, 0],
          expected: '1',
          ...(instance !== undefined && { instance }),
        })
      ),
      defs: {
        outer: {
          wires: [],
          in: [[0, 0]],
          out: [[5, 0]],
          modules: [
            { name: 'mid', def: 'inner', in: [[1, 0]], out: [[4, 0]] },
            { name: 'other', def: 'inner', in: [[1, 1]], out: [[4, 1]] },
          ],
        },
        inner: { wires: [], in: [[0, 0]], out: [[3, 0]] },
      },
    });
    const outer = { main: false, id: 'outer' } as const;
    const testerInstancesOf = (p: CircuitJson) =>
      (p.components ?? []).map((c) =>
        c.type === 'tester' ? c.instance : null
      );

    it('改名した本体を通るパスを書き換える（outer を使う a・b の両方）', () => {
      const p = nested(['a/mid', 'b/mid', 'a/mid/x']);
      const result = renameModule(p, outer, 0, 'M');
      expect(result.defs!.outer.modules![0].name).toBe('M');
      expect(testerInstancesOf(result)).toEqual(['a/M', 'b/M', 'a/M/x']);
    });

    it('関係のないパス・宙に浮いたパス・instance のない tester は変えない', () => {
      const p = nested(['a/other', 'zzz/mid', undefined]);
      const result = renameModule(p, outer, 0, 'M');
      expect(testerInstancesOf(result)).toEqual([
        'a/other',
        'zzz/mid',
        undefined,
      ]);
      expect(result.components).toBe(p.components);
    });

    it('名前を消す改名（null）では tester を書き換えない', () => {
      const p = nested(['a/mid']);
      const result = renameModule(p, outer, 0, null);
      expect(testerInstancesOf(result)).toEqual(['a/mid']);
    });
  });
});
