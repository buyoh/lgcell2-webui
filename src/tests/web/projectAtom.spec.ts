import { createStore } from 'jotai';
import type { WasmCircuitInput } from '../../web/libs/lgcell2-core/lgcell2_core';
import {
  projectAtom,
  circuitRefsAtom,
  addSubCircuit,
  removeSubCircuit,
  validateSubCircuitName,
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
        addSubCircuit(minimalProject(), 'inv'),
        'nand'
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
      const project = addSubCircuit(minimalProject(), 'inverter');
      expect(project.sub_circuits).toBeDefined();
      expect(project.sub_circuits!.has('inverter')).toBe(true);
      const sub = project.sub_circuits!.get('inverter')!;
      expect(sub.wires).toEqual([]);
      expect(sub.sub_input).toEqual([]);
      expect(sub.sub_output).toEqual([]);
    });

    it('既存のワイヤやサブ回路は保持される', () => {
      const base: WasmCircuitInput = {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
      };
      const project = addSubCircuit(base, 'inv');
      expect(project.wires).toHaveLength(1);
      const project2 = addSubCircuit(project, 'nand');
      expect(project2.sub_circuits!.has('inv')).toBe(true);
      expect(project2.sub_circuits!.has('nand')).toBe(true);
    });

    it('同名を追加すると上書きされる', () => {
      let project = addSubCircuit(minimalProject(), 'inv');
      // wires を手動で設定
      const subs = new Map(project.sub_circuits!);
      subs.set('inv', {
        wires: [{ src: [0, 0], dst: [1, 0], kind: 'negative' }],
        sub_input: [],
        sub_output: [],
      });
      project = { ...project, sub_circuits: subs };
      // 同名で再追加すると空に上書き
      const overwritten = addSubCircuit(project, 'inv');
      expect(overwritten.sub_circuits!.get('inv')!.wires).toEqual([]);
    });
  });

  describe('removeSubCircuit', () => {
    it('サブ回路を削除できる', () => {
      const project = addSubCircuit(
        addSubCircuit(minimalProject(), 'inv'),
        'nand'
      );
      const result = removeSubCircuit(project, 'inv');
      expect(result.sub_circuits!.has('inv')).toBe(false);
      expect(result.sub_circuits!.has('nand')).toBe(true);
    });

    it('存在しない名前を削除しても問題ない', () => {
      const project = addSubCircuit(minimalProject(), 'inv');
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
      const project = addSubCircuit(minimalProject(), 'inv');
      expect(validateSubCircuitName(project, 'inv')).toBe(
        '同名のサブ回路が既に存在します'
      );
    });

    it('"Main" をサブ回路名として使える（CircuitRef が構造的に区別するため）', () => {
      const project = minimalProject();
      expect(validateSubCircuitName(project, 'Main')).toBeNull();
    });
  });
});
