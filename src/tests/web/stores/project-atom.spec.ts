import { createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import type { CircuitJson } from '../../../web/libs/lgcell2-core/lgcell2_core';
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
  hasCircularDependency,
} from '../../../web/stores/projectAtom';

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
      expect(sub.out).toEqual([[2, 0]]);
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
        [1, 0],
        [1, 1],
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

    it('ポート列がモジュールのポートセルに重なるとエラー', () => {
      // 入力 2 個: (4,2),(4,3) → (4,3) がモジュール入力と重複
      expect(validatePortRelocation(sub, 'input', { x: 4, y: 2 })).toBe(
        'ポートがモジュールと重複しています'
      );
      expect(validatePortRelocation(sub, 'output', { x: 5, y: 3 })).toBe(
        'ポートがモジュールと重複しています'
      );
    });

    it('ポートの無いモジュール矩形内のセルに重なってもエラー', () => {
      // (4,4) は入力ポートは無いが矩形内
      expect(validatePortRelocation(sub, 'input', { x: 4, y: 4 })).toBe(
        'ポートがモジュールと重複しています'
      );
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
});
