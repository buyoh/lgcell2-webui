import { createStore } from 'jotai';
import type { WasmCircuitInput } from '../../web/libs/lgcell2-core/lgcell2_core';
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
} from '../../web/stores/projectAtom';

/** テスト用の最小プロジェクト */
function minimalProject(): WasmCircuitInput {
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
      expect(project.sub_circuits).toBeDefined();
      expect(project.sub_circuits!.has('inverter')).toBe(true);
      const sub = project.sub_circuits!.get('inverter')!;
      expect(sub.wires).toEqual([]);
      expect(sub.sub_input).toEqual([[0, 0]]);
      expect(sub.sub_output).toEqual([[2, 0]]);
    });

    it('既存のワイヤやサブ回路は保持される', () => {
      const base: WasmCircuitInput = {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      };
      const project = addSubCircuit(base, 'inv', 1, 1);
      expect(project.wires).toHaveLength(1);
      const project2 = addSubCircuit(project, 'nand', 1, 1);
      expect(project2.sub_circuits!.has('inv')).toBe(true);
      expect(project2.sub_circuits!.has('nand')).toBe(true);
    });

    it('同名を追加すると上書きされる', () => {
      let project = addSubCircuit(minimalProject(), 'inv', 1, 1);
      // wires を手動で設定
      const subs = new Map(project.sub_circuits!);
      subs.set('inv', {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'negative' }],
        sub_input: [],
        sub_output: [],
      });
      project = { ...project, sub_circuits: subs };
      // 同名で再追加すると空に上書き
      const overwritten = addSubCircuit(project, 'inv', 2, 2);
      expect(overwritten.sub_circuits!.get('inv')!.wires).toEqual([]);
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
      expect(result.sub_circuits!.has('inv')).toBe(false);
      expect(result.sub_circuits!.has('nand')).toBe(true);
    });

    it('存在しない名前を削除しても問題ない', () => {
      const project = addSubCircuit(minimalProject(), 'inv', 1, 1);
      const result = removeSubCircuit(project, 'nonexistent');
      expect(result.sub_circuits!.has('inv')).toBe(true);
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
      const sub = project.sub_circuits!.get('gate')!;
      expect(sub.sub_input).toEqual([
        [0, 0],
        [0, 1],
      ]);
      expect(sub.sub_output).toEqual([
        [3, 0],
        [3, 1],
        [3, 2],
      ]);
    });

    it('inputCount=0 のとき入力ポートは空', () => {
      const project = addSubCircuit(minimalProject(), 'out_only', 0, 2);
      const sub = project.sub_circuits!.get('out_only')!;
      expect(sub.sub_input).toEqual([]);
      expect(sub.sub_output).toEqual([
        [1, 0],
        [1, 1],
      ]);
    });
  });

  describe('relocateSubInput', () => {
    it('入力ポートを指定位置に再配置する', () => {
      const project = addSubCircuit(minimalProject(), 'inv', 2, 1);
      const result = relocateSubInput(project, 'inv', { x: 5, y: 3 });
      const sub = result.sub_circuits!.get('inv')!;
      expect(sub.sub_input).toEqual([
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
      const sub = result.sub_circuits!.get('inv')!;
      expect(sub.sub_output).toEqual([
        [10, 1],
        [10, 2],
      ]);
    });
  });

  describe('validatePortRelocation', () => {
    it('入力ポートが出力ポートより左であれば null', () => {
      const sub = {
        wires: [],
        sub_input: [[0, 0]] as [number, number][],
        sub_output: [[5, 0]] as [number, number][],
      };
      expect(validatePortRelocation(sub, 'input', { x: 3, y: 0 })).toBeNull();
    });

    it('入力ポートが出力ポートと同じ x ならエラー', () => {
      const sub = {
        wires: [],
        sub_input: [[0, 0]] as [number, number][],
        sub_output: [[5, 0]] as [number, number][],
      };
      expect(
        validatePortRelocation(sub, 'input', { x: 5, y: 0 })
      ).not.toBeNull();
    });

    it('出力ポートが入力ポートより右であれば null', () => {
      const sub = {
        wires: [],
        sub_input: [[2, 0]] as [number, number][],
        sub_output: [[5, 0]] as [number, number][],
      };
      expect(validatePortRelocation(sub, 'output', { x: 3, y: 0 })).toBeNull();
    });

    it('出力ポートが入力ポートより左ならエラー', () => {
      const sub = {
        wires: [],
        sub_input: [[2, 0]] as [number, number][],
        sub_output: [[5, 0]] as [number, number][],
      };
      expect(
        validatePortRelocation(sub, 'output', { x: 1, y: 0 })
      ).not.toBeNull();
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
      const subs = new Map(project.sub_circuits!);
      const subA = subs.get('a')!;
      subs.set('a', {
        ...subA,
        modules: [
          { type: 'sub', sub_circuit: 'b', input: [[0, 0]], output: [[1, 0]] },
        ],
      });
      project = { ...project, sub_circuits: subs };
      // b の中に a を配置 → 循環
      expect(hasCircularDependency(project, 'b', 'a')).toBe(true);
    });

    it('サブ回路がなければ false', () => {
      const project = minimalProject();
      expect(hasCircularDependency(project, 'a', 'b')).toBe(false);
    });
  });
});
