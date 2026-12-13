import { createStore } from 'jotai';
import { assert, describe, it, expect } from 'vitest';
import type { CircuitJson } from 'lgcell2-core';
import {
  projectAtom,
  circuitRefsAtom,
  addSubCircuit,
  removeSubCircuit,
  validateSubCircuitName,
  generatePortCoords,
  relocateSubInput,
  relocateSubOutput,
  validatePortRelocation,
  setDefPortCount,
  renameDef,
  removeDefWithModules,
} from '../../../web/stores/projectAtom';
import {
  findDefUsages,
  hasCircularDependency,
} from '../../../web/utils/circuitDefs';

/** テスト用の最小プロジェクト */
function minimalProject(): CircuitJson {
  return { wires: [] };
}

describe('projectAtom', () => {
  describe('circuitRefsAtom', () => {
    it('サブ回路が無い場合、Main のみを返す', () => {
      const store = createStore();
      store.set(projectAtom, minimalProject());
      const refs = store.get(circuitRefsAtom);
      expect(refs).toEqual([{ main: true }]);
    });

    it('サブ回路がある場合、Main + サブ回路を返す', () => {
      const store = createStore();
      const project = addSubCircuit(
        addSubCircuit(minimalProject(), 'inv', 1, 1),
        'nand',
        1,
        1
      );
      store.set(projectAtom, project);
      const refs = store.get(circuitRefsAtom);
      expect(refs).toHaveLength(3);
      expect(refs[0]).toEqual({ main: true });
      expect(refs[1]).toEqual({ main: false, id: 'inv' });
      expect(refs[2]).toEqual({ main: false, id: 'nand' });
    });
  });

  describe('addSubCircuit', () => {
    it('サブ回路を追加できる', () => {
      const project = addSubCircuit(minimalProject(), 'inverter', 1, 1);
      expect(project.defs).toHaveProperty('inverter');
      const sub = project.defs!.inverter;
      expect(sub.wires).toEqual([]);
      expect(sub.in).toEqual([[0, 0]]);
      // 入力列 x=0 と出力列 x=3 の間に 2 列の帯ができる
      expect(sub.out).toEqual([[3, 0]]);
    });

    it('既存のワイヤやサブ回路は保持される', () => {
      const base: CircuitJson = {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      };
      const project = addSubCircuit(base, 'inv', 1, 1);
      expect(project.wires).toHaveLength(1);
      const project2 = addSubCircuit(project, 'nand', 1, 1);
      expect(project2.defs).toHaveProperty('inv');
      expect(project2.defs).toHaveProperty('nand');
    });

    it('同名を追加すると上書きされる', () => {
      let project = addSubCircuit(minimalProject(), 'inv', 1, 1);
      // wires を手動で設定
      project = {
        ...project,
        defs: {
          inv: {
            wires: [{ src: [0, 0], dst: [1, 0], kind: 'negative' }],
            in: [],
            out: [],
          },
        },
      };
      // 同名で再追加すると空に上書き
      const overwritten = addSubCircuit(project, 'inv', 2, 2);
      expect(overwritten.defs!.inv.wires).toEqual([]);
    });
  });

  describe('removeSubCircuit', () => {
    it('サブ回路を削除できる', () => {
      const project = addSubCircuit(
        addSubCircuit(minimalProject(), 'inv', 1, 1),
        'nand',
        1,
        1
      );
      const result = removeSubCircuit(project, 'inv');
      expect(result.defs).not.toHaveProperty('inv');
      expect(result.defs).toHaveProperty('nand');
    });

    it('存在しない名前を削除しても問題ない', () => {
      const project = addSubCircuit(minimalProject(), 'inv', 1, 1);
      const result = removeSubCircuit(project, 'nonexistent');
      expect(result.defs).toHaveProperty('inv');
    });
  });

  describe('validateSubCircuitName', () => {
    it('有効な名前は null を返す', () => {
      const project = minimalProject();
      expect(validateSubCircuitName(project, 'inverter')).toBeNull();
    });

    it('空文字はエラー', () => {
      const project = minimalProject();
      expect(validateSubCircuitName(project, '')).toBe(
        '識別子を入力してください'
      );
    });

    it('空白のみはエラー', () => {
      const project = minimalProject();
      expect(validateSubCircuitName(project, '  ')).toBe(
        '識別子を入力してください'
      );
    });

    it('重複する名前はエラー', () => {
      const project = addSubCircuit(minimalProject(), 'inv', 1, 1);
      expect(validateSubCircuitName(project, 'inv')).toBe(
        '同名のサブ回路が既に存在します'
      );
    });

    it('Object.prototype のプロパティ名も未使用の名前として扱う（defs が Record になったため）', () => {
      const project = minimalProject();
      expect(validateSubCircuitName(project, 'constructor')).toBeNull();
      expect(validateSubCircuitName(project, 'toString')).toBeNull();
    });

    it('"__proto__" や "constructor" をサブ回路名として追加・削除できる', () => {
      const store = createStore();
      let project = addSubCircuit(minimalProject(), '__proto__', 1, 1);
      project = addSubCircuit(project, 'constructor', 1, 1);
      store.set(projectAtom, project);
      expect(store.get(circuitRefsAtom)).toEqual([
        { main: true },
        { main: false, id: '__proto__' },
        { main: false, id: 'constructor' },
      ]);
      expect(validateSubCircuitName(project, '__proto__')).toBe(
        '同名のサブ回路が既に存在します'
      );
      const removed = removeSubCircuit(project, '__proto__');
      expect(Object.keys(removed.defs!)).toEqual(['constructor']);
    });

    it('"Main" をサブ回路名として使える（CircuitRef が構造的に区別するため）', () => {
      const project = minimalProject();
      expect(validateSubCircuitName(project, 'Main')).toBeNull();
    });
  });

  describe('generatePortCoords', () => {
    it('指定 x で 0..count-1 の座標を返す', () => {
      expect(generatePortCoords(3, 2)).toEqual([
        [3, 0],
        [3, 1],
      ]);
    });

    it('count=0 のとき空配列を返す', () => {
      expect(generatePortCoords(0, 0)).toEqual([]);
    });
  });

  describe('addSubCircuit (ポート座標)', () => {
    it('inputCount=2, outputCount=3 で正しいポート座標を生成する', () => {
      const project = addSubCircuit(minimalProject(), 'gate', 2, 3);
      const sub = project.defs!.gate;
      expect(sub.in).toEqual([
        [0, 0],
        [0, 1],
      ]);
      expect(sub.out).toEqual([
        [3, 0],
        [3, 1],
        [3, 2],
      ]);
    });

    it('inputCount=0 のとき入力ポートは空', () => {
      const project = addSubCircuit(minimalProject(), 'out_only', 0, 2);
      const sub = project.defs!.out_only;
      expect(sub.in).toEqual([]);
      expect(sub.out).toEqual([
        [3, 0],
        [3, 1],
      ]);
    });
  });

  describe('relocateSubInput', () => {
    it('入力ポートを指定位置に再配置する', () => {
      const project = addSubCircuit(minimalProject(), 'inv', 2, 1);
      const result = relocateSubInput(project, 'inv', { x: 5, y: 3 });
      const sub = result.defs!.inv;
      expect(sub.in).toEqual([
        [5, 3],
        [5, 4],
      ]);
    });

    it('存在しないサブ回路は無変更', () => {
      const project = minimalProject();
      const result = relocateSubInput(project, 'none', { x: 0, y: 0 });
      expect(result).toBe(project);
    });
  });

  describe('relocateSubOutput', () => {
    it('出力ポートを指定位置に再配置する', () => {
      const project = addSubCircuit(minimalProject(), 'inv', 1, 2);
      const result = relocateSubOutput(project, 'inv', { x: 10, y: 1 });
      const sub = result.defs!.inv;
      expect(sub.out).toEqual([
        [10, 1],
        [10, 2],
      ]);
    });
  });

  describe('validatePortRelocation', () => {
    it('入力ポートが出力ポートより左であれば null', () => {
      const sub = {
        wires: [],
        in: [[0, 0]] as [number, number][],
        out: [[5, 0]] as [number, number][],
      };
      expect(validatePortRelocation(sub, 'input', { x: 3, y: 0 })).toBeNull();
    });

    it('入力ポートが出力ポートと同じ x ならエラー', () => {
      const sub = {
        wires: [],
        in: [[0, 0]] as [number, number][],
        out: [[5, 0]] as [number, number][],
      };
      expect(
        validatePortRelocation(sub, 'input', { x: 5, y: 0 })
      ).not.toBeNull();
    });

    it('出力ポートが入力ポートより右であれば null', () => {
      const sub = {
        wires: [],
        in: [[2, 0]] as [number, number][],
        out: [[5, 0]] as [number, number][],
      };
      expect(validatePortRelocation(sub, 'output', { x: 3, y: 0 })).toBeNull();
    });

    it('出力ポートが入力ポートより左ならエラー', () => {
      const sub = {
        wires: [],
        in: [[2, 0]] as [number, number][],
        out: [[5, 0]] as [number, number][],
      };
      expect(
        validatePortRelocation(sub, 'output', { x: 1, y: 0 })
      ).not.toBeNull();
    });
  });

  describe('ポート再配置時のワイヤ追従', () => {
    function projectWithWires(): CircuitJson {
      return {
        wires: [],
        defs: {
          S: {
            wires: [
              // 入力ポート0 → 内部セル
              { src: [0, 0], dst: [1, 0], kind: 'positive' },
              // 入力ポート1 → 入力ポート0（同一列内の接続）
              { src: [0, 1], dst: [0, 0], kind: 'negative' },
              // 内部セル → 出力ポート0
              { src: [1, 0], dst: [3, 0], kind: 'positive' },
              // ポートと無関係
              { src: [1, 5], dst: [2, 5], kind: 'positive' },
              // 入力ポート1 → 出力ポート0（直結）
              { src: [0, 1], dst: [3, 0], kind: 'negative' },
            ],
            in: [
              [0, 0],
              [0, 1],
            ],
            out: [[3, 0]],
          },
        },
      };
    }

    it('入力ポートの再配置で接続ワイヤの端点が同じインデックスの新ポートへ移動する', () => {
      // 1 段下へずらす: 新ポート0 = 旧ポート1 の位置になるが、旧座標基準で同時に移動する
      const result = relocateSubInput(projectWithWires(), 'S', { x: 0, y: 1 });
      const sub = result.defs!.S;
      expect(sub.in).toEqual([
        [0, 1],
        [0, 2],
      ]);
      expect(sub.wires).toEqual([
        { src: [0, 1], dst: [1, 0], kind: 'positive' },
        { src: [0, 2], dst: [0, 1], kind: 'negative' },
        { src: [1, 0], dst: [3, 0], kind: 'positive' },
        { src: [1, 5], dst: [2, 5], kind: 'positive' },
        { src: [0, 2], dst: [3, 0], kind: 'negative' },
      ]);
    });

    it('出力ポートの再配置で接続ワイヤの端点が新ポートへ移動する', () => {
      const result = relocateSubOutput(projectWithWires(), 'S', { x: 6, y: 4 });
      const sub = result.defs!.S;
      expect(sub.out).toEqual([[6, 4]]);
      expect(sub.wires).toEqual([
        { src: [0, 0], dst: [1, 0], kind: 'positive' },
        { src: [0, 1], dst: [0, 0], kind: 'negative' },
        { src: [1, 0], dst: [6, 4], kind: 'positive' },
        { src: [1, 5], dst: [2, 5], kind: 'positive' },
        { src: [0, 1], dst: [6, 4], kind: 'negative' },
      ]);
    });
  });

  describe('validatePortRelocation（モジュールとの重複）', () => {
    // 1 入力 / 3 出力のモジュール。占有矩形は x=4..5, y=3..5
    const sub = {
      wires: [],
      modules: [
        {
          def: 'X',
          in: [[4, 3]] as [number, number][],
          out: [
            [5, 3],
            [5, 4],
            [5, 5],
          ] as [number, number][],
        },
      ],
      in: [
        [0, 0],
        [0, 1],
      ] as [number, number][],
      out: [[10, 0]] as [number, number][],
    };

    it('同じ向きの重なり（定義の入力 ↔ 中のモジュールの入力、出力 ↔ 出力）は許可する', () => {
      // 入力 2 個: (4,2),(4,3) → (4,3) がモジュール入力と同じ向きで重なる
      expect(validatePortRelocation(sub, 'input', { x: 4, y: 2 })).toBeNull();
      expect(validatePortRelocation(sub, 'output', { x: 5, y: 3 })).toBeNull();
    });

    it('逆向きの重なり（定義の入力 ↔ 中のモジュールの出力など）は拒否する', () => {
      expect(validatePortRelocation(sub, 'input', { x: 5, y: 4 })).toBe(
        '入力ポートを中のモジュールの出力ポートに重ねることはできません'
      );
      expect(validatePortRelocation(sub, 'output', { x: 4, y: 3 })).toBe(
        '出力ポートを中のモジュールの入力ポートに重ねることはできません'
      );
    });

    it('箱の中のポートでないセルに重なっても許可する（仕様にない占有矩形の規則を削除した）', () => {
      // (4,4),(4,5) は箱の中だが、モジュールのポートではない
      expect(validatePortRelocation(sub, 'input', { x: 4, y: 4 })).toBeNull();
    });

    it('モジュール矩形の外側に隣接する位置なら null', () => {
      expect(validatePortRelocation(sub, 'input', { x: 3, y: 3 })).toBeNull();
      expect(validatePortRelocation(sub, 'input', { x: 4, y: 6 })).toBeNull();
      expect(validatePortRelocation(sub, 'input', { x: 4, y: 1 })).toBeNull();
    });
  });

  describe('validatePortRelocation（既存ワイヤとの重複）', () => {
    const sub = {
      wires: [
        { src: [0, 0], dst: [2, 0], kind: 'positive' as const },
        { src: [1, 0], dst: [2, 0], kind: 'positive' as const },
        { src: [0, 1], dst: [0, 0], kind: 'negative' as const },
      ] as { src: [number, number]; dst: [number, number]; kind: 'positive' }[],
      in: [
        [0, 0],
        [0, 1],
      ] as [number, number][],
      out: [[5, 0]] as [number, number][],
    };

    it('ポートでないワイヤ端点に重なるとエラー（自己ループ・重複ワイヤ防止）', () => {
      // (1,0) へ移動すると (0,0)->(2,0) が (1,0)->(2,0) と重複する
      expect(validatePortRelocation(sub, 'input', { x: 1, y: 0 })).toBe(
        'ポートが既存のワイヤと重複しています'
      );
      // (2,0) へ移動すると旧ポート0 (0,0) が (2,0) になり (0,0)->(2,0) が自己ループになる
      expect(validatePortRelocation(sub, 'input', { x: 2, y: 0 })).toBe(
        'ポートが既存のワイヤと重複しています'
      );
    });

    it('同じ種別の旧ポート位置へのずらし移動は許可', () => {
      expect(validatePortRelocation(sub, 'input', { x: 0, y: 1 })).toBeNull();
      expect(validatePortRelocation(sub, 'input', { x: 0, y: -1 })).toBeNull();
    });
  });

  describe('hasCircularDependency', () => {
    it('循環参照がなければ false', () => {
      const project = addSubCircuit(
        addSubCircuit(minimalProject(), 'a', 1, 1),
        'b',
        1,
        1
      );
      expect(hasCircularDependency(project, 'a', 'b')).toBe(false);
    });

    it('直接的な循環参照を検出する', () => {
      // a が b をモジュールとして使用 → b の中に a を配置したら循環
      let project = addSubCircuit(
        addSubCircuit(minimalProject(), 'a', 1, 1),
        'b',
        1,
        1
      );
      project = {
        ...project,
        defs: {
          ...project.defs,
          a: {
            ...project.defs!.a,
            modules: [{ def: 'b', in: [[0, 0]], out: [[1, 0]] }],
          },
        },
      };
      // b の中に a を配置 → 循環
      expect(hasCircularDependency(project, 'b', 'a')).toBe(true);
    });

    it('サブ回路がなければ false', () => {
      const project = minimalProject();
      expect(hasCircularDependency(project, 'a', 'b')).toBe(false);
    });
  });

  describe('ポート列の移動で、同じ向きに重ねた中のモジュールが追従する', () => {
    // full_adder の ha0 の形: 中のモジュール ha0 の入力列が、定義の入力 in0〜in1 と重なる
    function fullAdder(): CircuitJson {
      return {
        wires: [{ src: [0, 2], dst: [1, 2], kind: 'positive' }],
        defs: {
          half_adder: {
            wires: [],
            in: [
              [0, 0],
              [0, 1],
            ],
            out: [
              [3, 0],
              [3, 1],
            ],
          },
          full_adder: {
            wires: [{ src: [0, 2], dst: [4, 2], kind: 'positive' }],
            in: [
              [0, 0],
              [0, 1],
              [0, 2],
            ],
            out: [
              [6, 0],
              [6, 1],
            ],
            modules: [
              {
                name: 'ha0',
                def: 'half_adder',
                in: [
                  [0, 0],
                  [0, 1],
                ],
                out: [
                  [2, 0],
                  [2, 1],
                ],
              },
            ],
          },
        },
      };
    }

    it('入力ポート列を動かすと、ha0 の入力列も同じ量だけ動く', () => {
      const project = fullAdder();
      const sub = project.defs!.full_adder;
      expect(validatePortRelocation(sub, 'input', { x: 0, y: 3 })).toBeNull();
      const result = relocateSubInput(project, 'full_adder', { x: 0, y: 3 });
      const moved = result.defs!.full_adder;
      expect(moved.in).toEqual([
        [0, 3],
        [0, 4],
        [0, 5],
      ]);
      expect(moved.modules![0].in).toEqual([
        [0, 3],
        [0, 4],
      ]);
      expect(moved.modules![0].out).toEqual([
        [2, 0],
        [2, 1],
      ]);
      expect(moved.wires).toEqual([
        { src: [0, 5], dst: [4, 2], kind: 'positive' },
      ]);
    });

    it('追従で中のモジュールの出力列が入力列より右でなくなる移動は拒否する', () => {
      // 入力列を x=3 に動かすと、ha0 は入力 x=3・出力 x=2 になる
      expect(
        validatePortRelocation(fullAdder().defs!.full_adder, 'input', {
          x: 3,
          y: 0,
        })
      ).toBe(
        '中のモジュール ha0 の出力列が入力列より右でなくなるため移動できません'
      );
    });

    it('中のモジュールの列の一部だけが定義ポートと重なるなら拒否する', () => {
      const project = fullAdder();
      const sub = {
        ...project.defs!.full_adder,
        in: [[0, 1]] as [number, number][],
      };
      expect(validatePortRelocation(sub, 'input', { x: 0, y: 5 })).toBe(
        '中のモジュール ha0 のポート列の一部が定義ポートと重なっているため移動できません'
      );
    });
  });

  describe('setDefPortCount', () => {
    /** inv（1→1）を Main と定義 host の中で使う */
    function project(): CircuitJson {
      return {
        wires: [{ src: [9, 9], dst: [1, 0], kind: 'positive' }],
        modules: [{ name: 'inv0', def: 'inv', in: [[1, 0]], out: [[2, 0]] }],
        defs: {
          inv: { wires: [], in: [[0, 0]], out: [[3, 0]] },
          host: {
            wires: [],
            in: [[0, 0]],
            out: [[5, 0]],
            modules: [{ def: 'inv', in: [[1, 3]], out: [[2, 3]] }],
          },
          other: { wires: [], in: [[0, 0]], out: [[3, 0]] },
        },
      };
    }

    it('末尾に追加し、Main・別の定義の中のモジュールの同じ側の列も揃える', () => {
      const p = project();
      const result = setDefPortCount(p, 'inv', 'in', 3);
      assert(result.ok);
      expect(result.project.defs!.inv.in).toEqual([
        [0, 0],
        [0, 1],
        [0, 2],
      ]);
      expect(result.project.modules![0].in).toEqual([
        [1, 0],
        [1, 1],
        [1, 2],
      ]);
      expect(result.project.defs!.host.modules![0].in).toEqual([
        [1, 3],
        [1, 4],
        [1, 5],
      ]);
      // 使っていない定義は同じ参照のまま
      expect(result.project.defs!.other).toBe(p.defs!.other);
    });

    it('末尾から削除し、そのセルにつながるワイヤは残す', () => {
      const added = setDefPortCount(project(), 'inv', 'out', 2);
      assert(added.ok);
      const removed = setDefPortCount(added.project, 'inv', 'out', 1);
      assert(removed.ok);
      expect(removed.project.defs!.inv.out).toEqual([[3, 0]]);
      expect(removed.project.modules![0].out).toEqual([[2, 0]]);
      expect(removed.project.wires).toEqual(project().wires);
    });

    it('定義の追加先にセルがあれば拒否する', () => {
      const p = project();
      p.defs!.inv = {
        ...p.defs!.inv,
        wires: [{ src: [0, 1], dst: [1, 1], kind: 'positive' }],
      };
      const result = setDefPortCount(p, 'inv', 'in', 2);
      assert(!result.ok);
      expect(result.reasons).toEqual([
        '追加先 (0, 1) にセルがあります。ポート列を移動してから追加してください',
      ]);
    });

    it('モジュールの追加先にセルがあれば拒否し、該当するモジュールを列挙する', () => {
      const p = project();
      p.wires = [{ src: [9, 9], dst: [2, 1], kind: 'positive' }];
      const result = setDefPortCount(p, 'inv', 'out', 2);
      assert(!result.ok);
      expect(result.reasons).toEqual([
        'inv0（Main）の出力列の追加先 (2, 1) にセルがあります',
      ]);
    });

    it('空の列への追加は、反対側の列の先頭から入力なら x-2・出力なら x+2 に置く', () => {
      const p: CircuitJson = {
        wires: [],
        modules: [{ def: 'half', in: [], out: [[5, 2]] }],
        defs: { half: { wires: [], in: [], out: [[3, 1]] } },
      };
      const result = setDefPortCount(p, 'half', 'in', 1);
      assert(result.ok);
      expect(result.project.defs!.half.in).toEqual([[1, 1]]);
      expect(result.project.modules![0].in).toEqual([[3, 2]]);
    });
  });

  describe('renameDef', () => {
    it('すべての modules[].def の参照を書き換え、defs のキーの順序を保つ', () => {
      const p: CircuitJson = {
        wires: [],
        modules: [{ name: 'a0', def: 'a', in: [[0, 0]], out: [[1, 0]] }],
        defs: {
          first: { wires: [], in: [], out: [] },
          a: { wires: [], in: [[0, 0]], out: [[3, 0]] },
          user: {
            wires: [],
            in: [[0, 0]],
            out: [[3, 0]],
            modules: [{ def: 'a', in: [[1, 0]], out: [[2, 0]] }],
          },
        },
      };
      const result = renameDef(p, 'a', 'b');
      expect(Object.keys(result.defs!)).toEqual(['first', 'b', 'user']);
      expect(result.modules![0]).toEqual({
        name: 'a0',
        def: 'b',
        in: [[0, 0]],
        out: [[1, 0]],
      });
      expect(result.defs!.user.modules![0].def).toBe('b');
      expect(result.defs!.first).toBe(p.defs!.first);
    });

    it('改名先の定義がすでにあれば何もしない（定義が黙って消えないように）', () => {
      const p: CircuitJson = {
        wires: [],
        defs: {
          a: { wires: [], in: [[0, 0]], out: [[3, 0]] },
          b: { wires: [], in: [[0, 0]], out: [[5, 0]] },
        },
      };
      expect(renameDef(p, 'a', 'b')).toBe(p);
    });

    it('__proto__ への改名も自身のプロパティになる', () => {
      const p: CircuitJson = {
        wires: [],
        defs: { a: { wires: [], in: [[0, 0]], out: [[3, 0]] } },
      };
      const result = renameDef(p, 'a', '__proto__');
      expect(Object.keys(result.defs!)).toEqual(['__proto__']);
      expect(Object.getPrototypeOf(result.defs)).toBe(Object.prototype);
    });
  });

  describe('removeDefWithModules / findDefUsages', () => {
    const p: CircuitJson = {
      wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      modules: [
        { def: 'a', in: [[1, 0]], out: [[2, 0]] },
        { def: 'b', in: [[5, 0]], out: [[6, 0]] },
      ],
      defs: {
        a: { wires: [], in: [[0, 0]], out: [[3, 0]] },
        b: { wires: [], in: [[0, 0]], out: [[3, 0]] },
        user: {
          wires: [],
          in: [[0, 0]],
          out: [[5, 0]],
          modules: [
            { def: 'a', in: [[1, 0]], out: [[2, 0]] },
            { def: 'a', in: [[1, 2]], out: [[2, 2]] },
          ],
        },
      },
    };

    it('使用箇所を Main → 定義の順に、回路ごとの数で返す', () => {
      expect(findDefUsages(p, 'a')).toEqual([
        { host: { main: true }, count: 1 },
        { host: { main: false, id: 'user' }, count: 2 },
      ]);
      expect(findDefUsages(p, 'user')).toEqual([]);
    });

    it('定義と、それを使うモジュールを取り除き、ワイヤは残す', () => {
      const result = removeDefWithModules(p, 'a');
      expect(Object.keys(result.defs!)).toEqual(['b', 'user']);
      expect(result.modules!.map((m) => m.def)).toEqual(['b']);
      expect(result.defs!.user.modules).toEqual([]);
      expect(result.wires).toEqual(p.wires);
    });
  });
});
