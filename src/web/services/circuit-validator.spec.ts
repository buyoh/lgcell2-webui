import { describe, it, expect } from 'vitest';
import type { CircuitJson, DefJson } from 'lgcell2-core';
import {
  CircuitValidatorImpl,
  DEPENDENCY_HAS_PROBLEM,
} from './circuit-validator';
import type {
  CreateSimulatorResult,
  ISimulatorFactory,
  SimulatorError,
} from './simulationService';
import { SimulatorStub } from '../../tests/web/fixtures/simulator-stub';

/** 構築の対象を表す名前。Main（ルートにワイヤやモジュールがある）か、定義だけを入れた構築の定義名 */
function targetOf(input: CircuitJson): string {
  if (input.wires.length > 0 || (input.modules ?? []).length > 0) {
    return 'main';
  }
  return Object.keys(input.defs ?? {})[0] ?? 'main';
}

/** 構築の対象ごとに結果を決めるファクトリ。生成したシミュレータと、構築した対象を記録する */
class ScriptedFactory implements ISimulatorFactory {
  readonly built: string[] = [];
  readonly simulators: SimulatorStub[] = [];

  constructor(
    private readonly errors: Record<string, SimulatorError | undefined> = {}
  ) {}

  create(input: CircuitJson): CreateSimulatorResult {
    const target = targetOf(input);
    this.built.push(target);
    const error = this.errors[target];
    if (error) return { ok: false, error };
    const simulator = new SimulatorStub();
    this.simulators.push(simulator);
    return { ok: true, simulator };
  }
}

function error(
  code: string,
  subCircuitPath: string[] = [],
  pos: SimulatorError['pos'] = null
): SimulatorError {
  return { code, message: `core: ${code}`, subCircuitPath, pos };
}

const leaf: DefJson = { wires: [], in: [[0, 0]], out: [[2, 0]] };

/** Main が outer を使い、outer が inner を使う */
function nestedProject(): CircuitJson {
  return {
    wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }],
    modules: [{ name: 'o0', def: 'outer', in: [[1, 0]], out: [[2, 0]] }],
    defs: {
      outer: {
        wires: [],
        in: [[0, 0]],
        out: [[3, 0]],
        modules: [{ name: 'i0', def: 'inner', in: [[1, 0]], out: [[2, 0]] }],
      },
      inner: leaf,
      unused: leaf,
    },
  };
}

describe('CircuitValidatorImpl', () => {
  it('すべて構築できれば問題は 0 件で、生成したシミュレータを free する', () => {
    const factory = new ScriptedFactory();
    const problems = new CircuitValidatorImpl(factory).validate(
      nestedProject()
    );
    expect(problems).toEqual([]);
    expect(factory.built).toEqual(['main', 'outer', 'inner', 'unused']);
    expect(factory.simulators.every((s) => s.freed)).toBe(true);
  });

  it('定義の構築の失敗は、subCircuitPath の最後の定義の問題にする（pos はその定義の座標）', () => {
    const factory = new ScriptedFactory({
      unused: error('sub-cell-outside-band', ['unused'], { x: -1, y: 0 }),
    });
    const problems = new CircuitValidatorImpl(factory).validate(
      nestedProject()
    );
    expect(problems).toEqual([
      {
        circuit: { main: false, id: 'unused' },
        code: 'sub-cell-outside-band',
        message: 'セルが入力ポート列と出力ポート列の間（帯）にありません',
        pos: { x: -1, y: 0 },
      },
    ]);
  });

  it('subCircuitPath が空なら構築した対象の問題にする。表にないコードは core のメッセージを使う', () => {
    const factory = new ScriptedFactory({
      main: error('some-new-code', [], { x: 1, y: 0 }),
    });
    const problems = new CircuitValidatorImpl(factory).validate(
      nestedProject()
    );
    expect(problems).toEqual([
      {
        circuit: { main: true },
        code: 'some-new-code',
        message: 'core: some-new-code',
        pos: { x: 1, y: 0 },
      },
    ]);
  });

  it('依存先の定義の問題は依存先に記録し、構築した対象には webui-dependency-has-problem を記録する（重複はまとめる）', () => {
    const innerError = error('self-loop', ['outer', 'inner'], { x: 1, y: 1 });
    const factory = new ScriptedFactory({
      main: innerError,
      outer: innerError,
      inner: error('self-loop', ['inner'], { x: 1, y: 1 }),
    });
    const problems = new CircuitValidatorImpl(factory).validate(
      nestedProject()
    );
    expect(problems).toEqual([
      {
        circuit: { main: true },
        code: DEPENDENCY_HAS_PROBLEM,
        message: '定義 inner に問題があるため検証できません',
        pos: null,
      },
      {
        circuit: { main: false, id: 'outer' },
        code: DEPENDENCY_HAS_PROBLEM,
        message: '定義 inner に問題があるため検証できません',
        pos: null,
      },
      {
        circuit: { main: false, id: 'inner' },
        code: 'self-loop',
        message: '自分自身へのワイヤがあります',
        pos: { x: 1, y: 1 },
      },
    ]);
  });

  it('circular-dependency は、循環の上の定義ではそのまま、それを使うだけの回路では依存先の問題にする', () => {
    // a ⇄ b が循環し、user は a を使うだけ。Main は user を使う
    const project: CircuitJson = {
      wires: [],
      modules: [{ def: 'user', in: [[0, 0]], out: [[1, 0]] }],
      defs: {
        user: { ...leaf, modules: [{ def: 'a', in: [[1, 0]], out: [[2, 0]] }] },
        a: { ...leaf, modules: [{ def: 'b', in: [[1, 0]], out: [[2, 0]] }] },
        b: { ...leaf, modules: [{ def: 'a', in: [[1, 0]], out: [[2, 0]] }] },
      },
    };
    const circular = error('circular-dependency');
    const factory = new ScriptedFactory({
      main: circular,
      user: circular,
      a: circular,
      b: circular,
    });
    const problems = new CircuitValidatorImpl(factory).validate(project);
    expect(problems.map((p) => [p.circuit, p.code, p.message])).toEqual([
      [{ main: true }, DEPENDENCY_HAS_PROBLEM, '依存先の定義が循環しています'],
      [
        { main: false, id: 'user' },
        DEPENDENCY_HAS_PROBLEM,
        '依存先の定義が循環しています',
      ],
      [
        { main: false, id: 'a' },
        'circular-dependency',
        '定義が循環して参照されています',
      ],
      [
        { main: false, id: 'b' },
        'circular-dependency',
        '定義が循環して参照されています',
      ],
    ]);
  });

  describe('メモ化', () => {
    it('同じ参照のプロジェクトでは構築し直さない', () => {
      const factory = new ScriptedFactory();
      const validator = new CircuitValidatorImpl(factory);
      const project = nestedProject();
      validator.validate(project);
      factory.built.length = 0;

      validator.validate({ ...project });

      expect(factory.built).toEqual([]);
    });

    it('定義を 1 つ変えると、その定義・それを使う定義・Main だけを構築し直す', () => {
      const factory = new ScriptedFactory();
      const validator = new CircuitValidatorImpl(factory);
      const project = nestedProject();
      validator.validate(project);
      factory.built.length = 0;

      const edited: CircuitJson = {
        ...project,
        defs: {
          ...project.defs,
          inner: {
            ...leaf,
            wires: [{ src: [1, 0], dst: [1, 1], kind: 'negative' }],
          },
        },
      };
      validator.validate(edited);

      expect(factory.built).toEqual(['main', 'outer', 'inner']);
    });

    it('前回の問題は、構築し直さなくても返す', () => {
      const factory = new ScriptedFactory({
        unused: error('self-loop', ['unused'], { x: 0, y: 0 }),
      });
      const validator = new CircuitValidatorImpl(factory);
      const project = nestedProject();
      const first = validator.validate(project);
      const second = validator.validate({ ...project });
      expect(second).toEqual(first);
      expect(second).toHaveLength(1);
    });
  });
});
