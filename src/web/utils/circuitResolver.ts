import type { CircuitJson, DefJson } from '../libs/lgcell2-core/lgcell2_core';
import type { CircuitRef, SubPorts } from '../types/circuit';
import { getDef, reachableDefNames, setDef } from './circuitDefs';

/**
 * CircuitRef に対応する回路（1 つの回路の本体）を project から解決する。
 * 定義（defs）は含めない。編集・描画の対象はその回路の本体だけであるため
 */
export function resolveCircuitInput(
  project: CircuitJson,
  ref: CircuitRef
): CircuitJson {
  if (ref.main) {
    return {
      wires: project.wires,
      modules: project.modules,
      components: project.components,
    };
  }
  const sub = getDef(project, ref.id);
  return sub ? { wires: sub.wires, modules: sub.modules } : { wires: [] };
}

/**
 * Main 回路のシミュレーション入力を返す。defs には Main のモジュールから参照される定義だけを入れる。
 *
 * バグ修正: 以前は resolveCircuitInput の結果（定義を含まない）をシミュレータに渡していた。
 * core はモジュールの参照先の定義を defs から引くため、モジュールを配置した Main 回路は
 * 定義が見つからずシミュレータの生成に失敗し、シミュレーションされなかった。
 *
 * 参照されない定義を除く理由: core は defs のすべての定義を、使われているかに関わらず検証する。
 * 編集途中のサブ回路（帯制約に反するワイヤがあるなど）が 1 つでもあると、
 * それを使っていない Main 回路までシミュレーションできなくなる。
 */
export function resolveSimulationInput(project: CircuitJson): CircuitJson {
  // `defs[name] = …` の代入は name が `__proto__` だとプロトタイプを書き換えるため、fromEntries で作る
  const defs: Record<string, DefJson> = Object.fromEntries(
    Array.from(reachableDefNames(project, project.modules ?? []), (name) => [
      name,
      getDef(project, name)!,
    ])
  );
  return {
    wires: project.wires,
    components: project.components,
    modules: project.modules,
    defs,
  };
}

/**
 * CircuitRef に対応する回路入力データを project に書き戻した新しい project を返す。
 * 存在しないサブ回路を指す場合は project をそのまま返す。
 */
export function applyCircuitInput(
  project: CircuitJson,
  ref: CircuitRef,
  input: CircuitJson
): CircuitJson {
  if (ref.main) {
    return {
      ...project,
      wires: input.wires,
      modules: input.modules,
      components: input.components,
    };
  }
  const existing = getDef(project, ref.id);
  if (!existing) return project;
  return setDef(project, ref.id, {
    ...existing,
    wires: input.wires,
    modules: input.modules,
  });
}

/** サブ回路参照ならポート端子座標を返す。Main 回路・存在しないサブ回路なら undefined */
export function resolveSubPorts(
  project: CircuitJson,
  ref: CircuitRef
): SubPorts | undefined {
  if (ref.main) return undefined;
  const sub = getDef(project, ref.id);
  if (!sub) return undefined;
  return {
    inputPorts: sub.in.map(([x, y]) => ({ x, y })),
    outputPorts: sub.out.map(([x, y]) => ({ x, y })),
  };
}
