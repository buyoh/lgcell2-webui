import type {
  CircuitJson,
  ComponentJson,
  DefComponentJson,
  DefJson,
} from 'lgcell2-core';
import type { CircuitRef, SubPorts } from '../types/circuit';
import { getDef, reachableDefNames, setDef } from './circuitDefs';

/**
 * 値が undefined のフィールドを除いた本体を作る。
 * core の型付きコンストラクタは、キーがあって値が undefined の配列フィールドを拒否するため、キー自体を作らない
 */
function body(
  wires: CircuitJson['wires'],
  modules: CircuitJson['modules'],
  components: CircuitJson['components']
): CircuitJson {
  return {
    wires,
    ...(modules !== undefined && { modules }),
    ...(components !== undefined && { components }),
  };
}

/**
 * CircuitRef に対応する回路（1 つの回路の本体）を project から解決する。
 * 定義（defs）は含めない。編集・描画の対象はその回路の本体だけであるため。
 * 定義の components（DefComponentJson: ボタン・cell_light）は ComponentJson の部分集合なので、本体の型のまま返す
 */
export function resolveCircuitInput(
  project: CircuitJson,
  ref: CircuitRef
): CircuitJson {
  if (ref.main) {
    return body(project.wires, project.modules, project.components);
  }
  const sub = getDef(project, ref.id);
  return sub ? body(sub.wires, sub.modules, sub.components) : { wires: [] };
}

/** 定義に置ける UI コンポーネント（generator / tester は置けない。core が json エラーで拒否する） */
function isDefComponent(c: ComponentJson): c is DefComponentJson {
  return c.type !== 'generator' && c.type !== 'tester';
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
    const next: CircuitJson = {
      ...project,
      wires: input.wires,
      modules: input.modules,
      components: input.components,
    };
    if (next.modules === undefined) delete next.modules;
    if (next.components === undefined) delete next.components;
    return next;
  }
  const existing = getDef(project, ref.id);
  if (!existing) return project;
  // 本体の components に generator / tester が混ざっていたら定義には写さない（通常の編集では起きない）
  const next: DefJson = {
    ...existing,
    wires: input.wires,
    modules: input.modules,
    components: input.components?.filter(isDefComponent),
  };
  if (next.modules === undefined) delete next.modules;
  if (next.components === undefined) delete next.components;
  return setDef(project, ref.id, next);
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

/**
 * インスタンスパス（ルートからのインスタンス名の列）が指すインスタンスの定義名。
 * project で解決できなければ null（名前のないモジュールはパスで指せない）
 */
export function resolveInstancePath(
  project: CircuitJson,
  path: readonly string[]
): string | null {
  if (path.length === 0) return null;
  let modules = project.modules ?? [];
  let defName: string | null = null;
  for (const name of path) {
    const m = modules.find((mod) => mod.name === name);
    if (!m) return null;
    const def = getDef(project, m.def);
    if (!def) return null;
    defName = m.def;
    modules = def.modules ?? [];
  }
  return defName;
}
