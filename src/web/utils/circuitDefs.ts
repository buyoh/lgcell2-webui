import type { CircuitJson, DefJson, ModuleJson } from 'lgcell2-core';
import type { CircuitRef } from '../types/circuit';
import { MAIN_CIRCUIT_REF } from '../types/circuit';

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

/**
 * すべての本体（Main と各定義）のモジュールに fn を適用した新しい project を返す。
 * fn が null を返したモジュールは取り除く。変わらなかった本体・定義は同じ参照のまま残す
 * （CircuitValidatorImpl のメモ化が、編集していない定義を構築し直さないようにするため）
 */
export function mapModulesInProject(
  project: CircuitJson,
  fn: (module: ModuleJson, host: CircuitRef, index: number) => ModuleJson | null
): CircuitJson {
  const mapList = (
    modules: ModuleJson[] | undefined,
    host: CircuitRef
  ): ModuleJson[] | undefined => {
    if (!modules) return modules;
    let changed = false;
    const next: ModuleJson[] = [];
    modules.forEach((m, i) => {
      const mapped = fn(m, host, i);
      if (mapped !== m) changed = true;
      if (mapped) next.push(mapped);
    });
    return changed ? next : modules;
  };

  const modules = mapList(project.modules, MAIN_CIRCUIT_REF);
  let defs = project.defs;
  if (defs) {
    let changed = false;
    const entries = Object.entries(defs).map(
      ([name, def]): [string, DefJson] => {
        const mapped = mapList(def.modules, { main: false, id: name });
        if (mapped === def.modules) return [name, def];
        changed = true;
        return [name, { ...def, modules: mapped }];
      }
    );
    // `__proto__` を自身のプロパティとして扱うため fromEntries で作る
    if (changed) defs = Object.fromEntries(entries);
  }
  if (modules === project.modules && defs === project.defs) return project;
  // 値が undefined のキーを作らないよう、変わったフィールドだけを書き換える
  return {
    ...project,
    ...(modules !== project.modules && { modules }),
    ...(defs !== project.defs && { defs }),
  };
}

/** 定義 name を直接使っているモジュールの数を、置かれている回路ごとに返す（Main → 定義の順。0 個の回路は含めない） */
export function findDefUsages(
  project: CircuitJson,
  name: string
): { host: CircuitRef; count: number }[] {
  const usages: { host: CircuitRef; count: number }[] = [];
  const count = (modules: ModuleJson[] | undefined) =>
    (modules ?? []).filter((m) => m.def === name).length;
  const mainCount = count(project.modules);
  if (mainCount > 0) usages.push({ host: MAIN_CIRCUIT_REF, count: mainCount });
  for (const id of defNames(project)) {
    const n = count(getDef(project, id)!.modules);
    if (n > 0) usages.push({ host: { main: false, id }, count: n });
  }
  return usages;
}

/** 配置の候補 1 つ。置けない理由があれば reason に入れる */
export interface PlacementCandidate {
  name: string;
  placeable: boolean;
  reason: string | null;
}

/**
 * host に置けるかどうかを、定義ごとに返す（defNames の順）。
 * 置けないもの: host 自身（自分自身）、host へ到達できる定義（循環参照）、入出力のどちらかが空の定義（ポートなし）
 */
export function placementCandidates(
  project: CircuitJson,
  host: CircuitRef
): PlacementCandidate[] {
  return defNames(project).map((name) => {
    const def = getDef(project, name)!;
    let reason: string | null = null;
    if (!host.main && name === host.id) reason = '自分自身';
    else if (!host.main && hasCircularDependency(project, host.id, name)) {
      reason = '循環参照';
    } else if (def.in.length === 0 || def.out.length === 0) {
      reason = 'ポートなし';
    }
    return { name, placeable: reason === null, reason };
  });
}

/**
 * body の中で一意なインスタンス名を返す。`{base}{n}`（n は 0 から、使われていない最小の数）。
 * base は定義名の `/` を `_` に置き換えたもの（インスタンス名は `/` を含めない）。
 * 定義名が数字で終わるときは `{base}_{n}` にする（adder4 の 0 番目が adder40 と読めないように）
 */
export function nextInstanceName(body: CircuitJson, defName: string): string {
  let base = defName.replace(/\//g, '_');
  if (/\d$/.test(base)) base += '_';
  const used = new Set(
    (body.modules ?? []).flatMap((m) => (m.name !== undefined ? [m.name] : []))
  );
  let n = 0;
  while (used.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}

/** 定義 defName が UI パーツを（中のモジュールも含めて）持つか */
export function defHasUiComponents(
  project: CircuitJson,
  defName: string
): boolean {
  const def = getDef(project, defName);
  if (!def) return false;
  const names = [defName, ...reachableDefNames(project, def.modules ?? [])];
  return names.some(
    (name) => (getDef(project, name)?.components ?? []).length > 0
  );
}

/**
 * host の本体の index のモジュールに付ける名前の検証。null = 有効、string = エラー。
 * 空は「名前なし」（キーを消す）として許すが、UI パーツを持つ定義のモジュールでは拒否する
 * （core の unnamed-instance-with-ui-component が確定するため）
 */
export function validateInstanceName(
  project: CircuitJson,
  body: CircuitJson,
  index: number,
  name: string
): string | null {
  const m = body.modules?.[index];
  if (!m) return 'モジュールがありません';
  if (name === '') {
    return defHasUiComponents(project, m.def)
      ? 'UI パーツを持つ定義のモジュールには名前が必要です'
      : null;
  }
  if (name.includes('/')) return '/ は使えません';
  if (
    (body.modules ?? []).some((other, i) => i !== index && other.name === name)
  ) {
    return '同じ名前のモジュールがあります';
  }
  return null;
}
