import type { CircuitJson, DefJson } from 'lgcell2-core';
import type { CircuitProblem, CircuitRef } from '../types/circuit';
import { MAIN_CIRCUIT_REF } from '../types/circuit';
import { defNames, getDef, reachableDefNames } from '../utils/circuitDefs';
import { resolveSimulationInput } from '../utils/circuitResolver';
import { problemMessage } from './problem-messages';
import type { ISimulatorFactory } from './simulationService';

export type { CircuitProblem };

/** 依存先の定義の問題のために、構築した対象を検証できなかったことを表す webui 独自のコード */
export const DEPENDENCY_HAS_PROBLEM = 'webui-dependency-has-problem';

/**
 * プロジェクトのすべての回路（Main と各定義）の問題を集める。
 * 「回路の検証」は「実行用シミュレータの生成」と別の責務なので、別のインターフェースにする
 */
export interface CircuitValidator {
  validate(project: CircuitJson): CircuitProblem[];
}

/** 1 回の構築の対象 */
interface BuildTarget {
  /** メモ化のキー */
  key: string;
  circuit: CircuitRef;
  /** 構築に使うオブジェクトの参照の列。すべて同じ参照なら前回の結果を使う */
  refs: readonly unknown[];
  input: CircuitJson;
  /** 対象の定義が循環の上にあるか（Main は false） */
  onCycle: boolean;
}

interface CacheEntry {
  refs: readonly unknown[];
  problems: CircuitProblem[];
}

function sameRefs(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function circuitKey(ref: CircuitRef): string {
  return ref.main ? 'main' : `def:${ref.id}`;
}

/** 定義名の列から defs を作る。`__proto__` を安全に扱い、値が undefined のキーを作らないため fromEntries で作る */
function defsOf(
  project: CircuitJson,
  names: readonly string[]
): Record<string, DefJson> {
  return Object.fromEntries(
    names.flatMap((name) => {
      const def = getDef(project, name);
      return def ? [[name, def] as const] : [];
    })
  );
}

/** 名前と定義の参照を交互に並べた列（メモ化の比較用） */
function defRefs(project: CircuitJson, names: readonly string[]): unknown[] {
  return names.flatMap((name) => [name, getDef(project, name)]);
}

function buildTargets(project: CircuitJson): BuildTarget[] {
  const mainDeps = [
    ...reachableDefNames(project, project.modules ?? []),
  ].sort();
  const targets: BuildTarget[] = [
    {
      key: circuitKey(MAIN_CIRCUIT_REF),
      circuit: MAIN_CIRCUIT_REF,
      refs: [
        project.wires,
        project.modules,
        project.components,
        ...defRefs(project, mainDeps),
      ],
      input: resolveSimulationInput(project),
      onCycle: false,
    },
  ];
  for (const name of defNames(project)) {
    const def = getDef(project, name)!;
    const reached = reachableDefNames(project, def.modules ?? []);
    // core は defs のすべての定義を、参照されているかに関わらず検証するので、
    // ルートにモジュールを置かずに（wires: []）定義を検証できる
    const names = [name, ...[...reached].filter((n) => n !== name).sort()];
    targets.push({
      key: circuitKey({ main: false, id: name }),
      circuit: { main: false, id: name },
      refs: defRefs(project, names),
      input: { wires: [], defs: defsOf(project, names) },
      onCycle: reached.has(name),
    });
  }
  return targets;
}

/**
 * core に回路を構築させて検証する実装。core は 1 回の構築で最初の 1 件しか返さないため、回路ごとに構築する。
 * 前回の結果をメモ化し、変わっていない回路は構築し直さない
 */
export class CircuitValidatorImpl implements CircuitValidator {
  private cache = new Map<string, CacheEntry>();

  constructor(private readonly factory: ISimulatorFactory) {}

  validate(project: CircuitJson): CircuitProblem[] {
    const nextCache = new Map<string, CacheEntry>();
    const all: CircuitProblem[] = [];
    for (const target of buildTargets(project)) {
      const cached = this.cache.get(target.key);
      const problems =
        cached && sameRefs(cached.refs, target.refs)
          ? cached.problems
          : this.build(target);
      nextCache.set(target.key, { refs: target.refs, problems });
      all.push(...problems);
    }
    this.cache = nextCache;
    return orderProblems(project, all);
  }

  private build(target: BuildTarget): CircuitProblem[] {
    const result = this.factory.create(target.input);
    if (result.ok) {
      result.simulator.free();
      return [];
    }
    const { error } = result;
    const message = problemMessage(error.code, error.message);
    const path = error.subCircuitPath;
    const innermost = path.length > 0 ? path[path.length - 1] : null;
    const isTarget =
      innermost === null ||
      (!target.circuit.main && innermost === target.circuit.id);

    if (isTarget) {
      // circular-dependency は subCircuitPath が空なので、構築した対象に付いてしまう。
      // 対象が循環の上にないなら（循環する定義を使うだけなら）、依存先の問題として扱う
      if (error.code === 'circular-dependency' && !target.onCycle) {
        return [
          {
            circuit: target.circuit,
            code: DEPENDENCY_HAS_PROBLEM,
            message: '依存先の定義が循環しています',
            pos: null,
          },
        ];
      }
      return [
        { circuit: target.circuit, code: error.code, message, pos: error.pos },
      ];
    }
    return [
      {
        circuit: { main: false, id: innermost },
        code: error.code,
        message,
        pos: error.pos,
      },
      {
        circuit: target.circuit,
        code: DEPENDENCY_HAS_PROBLEM,
        message: `定義 ${innermost} に問題があるため検証できません`,
        pos: null,
      },
    ];
  }
}

/** (circuit, code, pos) が同じ問題を 1 つにまとめ、Main → 定義（defNames の順）に並べる */
function orderProblems(
  project: CircuitJson,
  problems: CircuitProblem[]
): CircuitProblem[] {
  const seen = new Set<string>();
  const byCircuit = new Map<string, CircuitProblem[]>();
  for (const p of problems) {
    const ck = circuitKey(p.circuit);
    const key = `${ck}|${p.code}|${p.pos ? `${p.pos.x},${p.pos.y}` : ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const list = byCircuit.get(ck);
    if (list) list.push(p);
    else byCircuit.set(ck, [p]);
  }
  const order = [
    circuitKey(MAIN_CIRCUIT_REF),
    ...defNames(project).map((id) => circuitKey({ main: false, id })),
  ];
  const ordered: CircuitProblem[] = [];
  for (const ck of order) {
    ordered.push(...(byCircuit.get(ck) ?? []));
    byCircuit.delete(ck);
  }
  // project にない定義（参照の切れた依存先など）の問題は末尾に置く
  for (const rest of byCircuit.values()) ordered.push(...rest);
  return ordered;
}
