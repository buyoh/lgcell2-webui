import type { CircuitJson, DefJson, ModuleJson } from 'lgcell2-core';

/*
 * プロジェクト（CircuitJson）の定義マップ `defs` へのアクセス。
 *
 * `defs` は `Record<string, DefJson>`（普通のオブジェクト）なので、`defs[name]` や `name in defs` は
 * `constructor` や `toString` のような Object.prototype のプロパティ名でも値を返してしまう。
 * 定義名はユーザーが入力するため、自身のプロパティかどうかを必ず確かめる。
 * Object.hasOwn は Vite の既定のビルドターゲット（Safari 14 など）にないため、hasOwnProperty.call を使う。
 */

/** 定義名 name の定義を返す。存在しなければ undefined */
export function getDef(
  project: CircuitJson,
  name: string
): DefJson | undefined {
  const defs = project.defs;
  if (!defs || !Object.prototype.hasOwnProperty.call(defs, name)) {
    return undefined;
  }
  return defs[name];
}

/** 定義名 name の定義が存在するか */
export function hasDef(project: CircuitJson, name: string): boolean {
  return getDef(project, name) !== undefined;
}

/** 定義名の一覧。追加順（ただしオブジェクトのキーの規則により、`1` のような整数の名前は先頭に数値順で並ぶ） */
export function defNames(project: CircuitJson): string[] {
  return project.defs ? Object.keys(project.defs) : [];
}

/**
 * modules から（ネストしたモジュールもたどって）参照される定義名の集合を返す。
 * 存在しない定義名は含めない
 */
export function reachableDefNames(
  project: CircuitJson,
  modules: ModuleJson[]
): Set<string> {
  const reached = new Set<string>();
  const queue = modules.map((m) => m.def);
  while (queue.length > 0) {
    const name = queue.pop()!;
    if (reached.has(name)) continue;
    const def = getDef(project, name);
    if (!def) continue;
    reached.add(name);
    for (const m of def.modules ?? []) queue.push(m.def);
  }
  return reached;
}

/**
 * サブ回路の依存関係グラフにおいて、from → to の経路が存在するか。
 * 存在する場合、to の中に from を配置すると循環参照になる。
 */
export function hasCircularDependency(
  project: CircuitJson,
  from: string,
  to: string
): boolean {
  const visited = new Set<string>();
  const queue = [to];
  while (queue.length > 0) {
    const current = queue.pop()!;
    if (current === from) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const sub = getDef(project, current);
    if (!sub || !sub.modules) continue;
    for (const m of sub.modules) {
      queue.push(m.def);
    }
  }
  return false;
}

/** 定義 name を def で追加・置換した新しい project を返す */
export function setDef(
  project: CircuitJson,
  name: string,
  def: DefJson
): CircuitJson {
  // 計算されたプロパティ名は `__proto__` でも自身のプロパティとして定義される
  return { ...project, defs: { ...project.defs, [name]: def } };
}

/** 定義 name を削除した新しい project を返す。存在しなければ project をそのまま返す */
export function deleteDef(project: CircuitJson, name: string): CircuitJson {
  if (!hasDef(project, name)) return project;
  const defs = { ...project.defs };
  delete defs[name];
  return { ...project, defs };
}
