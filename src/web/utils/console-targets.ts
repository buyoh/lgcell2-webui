import type {
  CircuitJson,
  ComponentJson,
  DefComponentJson,
} from 'lgcell2-core';
import type { ButtonKind } from '../types/circuit';
import type {
  ConsoleLightKind,
  ConsoleTarget,
  ConsoleTargetKind,
} from '../types/console';
import { getDef } from './circuitDefs';
import { parseInstancePath, resolveInstancePath } from './circuitResolver';

/*
 * コンソールボタン・ライトが指せるもの（参照先の候補）の列挙と、部品の（instance, target）の解決。
 * 描画（停止中を含む）と検証の両方で使い、解決の規則を二重に持たない。
 * webui の UiPartJson / toUiParts は 4 種類しか扱わないので、components の生の JSON を読む
 */

/** 参照先の役割。button はボタン（toggle / pulse / push）、light は表示コンポーネント（cell_light / cell_color3_light） */
export type TargetRole = 'button' | 'light';

const ROLE_KINDS: Record<TargetRole, ReadonlySet<ConsoleTargetKind>> = {
  button: new Set<ButtonKind>(['toggle_btn', 'pulse_btn', 'push_btn']),
  light: new Set<ConsoleLightKind>(['cell_light', 'cell_color3_light']),
};

/** 参照先の解決の失敗の理由（core のエラーコード） */
export type ResolveTargetFailure =
  | 'instance-not-found'
  | 'console-target-not-button'
  | 'console-target-not-light';

export type ResolveTargetResult<
  K extends ConsoleTargetKind = ConsoleTargetKind,
> =
  | { ok: true; target: ConsoleTarget<K> }
  | { ok: false; code: ResolveTargetFailure };

type AnyComponent = ComponentJson | DefComponentJson;

function kindOf(
  c: AnyComponent,
  role: TargetRole
): ConsoleTargetKind | undefined {
  const type = c.type as ConsoleTargetKind;
  return ROLE_KINDS[role].has(type) ? type : undefined;
}

function targetsIn(
  components: readonly AnyComponent[],
  role: TargetRole,
  instance: string
): ConsoleTarget[] {
  return components.flatMap((c) => {
    const kind = kindOf(c, role);
    return kind ? [{ instance, target: c.target, kind }] : [];
  });
}

function compareTarget(a: ConsoleTarget, b: ConsoleTarget): number {
  if (a.instance !== b.instance) return a.instance < b.instance ? -1 : 1;
  return a.target[0] - b.target[0] || a.target[1] - b.target[1];
}

/**
 * role の部品が指せる参照先の一覧。ルート（components の順）→ インスタンス（パスの辞書順、座標の順）。
 * 名前のないモジュールはパスで指せないのでたどらない。編集中に定義が循環していても止まるよう、
 * たどっている定義の列に同じ定義が出たらそこで打ち切る
 */
export function listTargets(
  project: CircuitJson,
  role: TargetRole
): ConsoleTarget[] {
  const root = targetsIn(project.components ?? [], role, '');
  const inner: ConsoleTarget[] = [];
  const walk = (
    modules: CircuitJson['modules'],
    prefix: string[],
    stack: string[]
  ) => {
    for (const m of modules ?? []) {
      if (m.name === undefined || stack.includes(m.def)) continue;
      const def = getDef(project, m.def);
      if (!def) continue;
      const path = [...prefix, m.name];
      inner.push(...targetsIn(def.components ?? [], role, path.join('/')));
      walk(def.modules, path, [...stack, m.def]);
    }
  };
  walk(project.modules, [], []);
  return [...root, ...inner.sort(compareTarget)];
}

const NOT_FOUND: Record<TargetRole, ResolveTargetFailure> = {
  button: 'console-target-not-button',
  light: 'console-target-not-light',
};

/**
 * 部品の（instance, target）を解決する。instance は core の表現（'/' 区切り。空文字列はルート）。
 * 空の要素を含むパス・名前のないモジュール・存在しないインスタンスは instance-not-found。
 * cell_color3_light は左上（R 端子）でだけ指せる
 */
export function resolveTarget(
  project: CircuitJson,
  role: 'button',
  instance: string,
  target: readonly [number, number]
): ResolveTargetResult<ButtonKind>;
export function resolveTarget(
  project: CircuitJson,
  role: 'light',
  instance: string,
  target: readonly [number, number]
): ResolveTargetResult<ConsoleLightKind>;
export function resolveTarget(
  project: CircuitJson,
  role: TargetRole,
  instance: string,
  target: readonly [number, number]
): ResolveTargetResult;
export function resolveTarget(
  project: CircuitJson,
  role: TargetRole,
  instance: string,
  target: readonly [number, number]
): ResolveTargetResult {
  const path = parseInstancePath(instance);
  if (path === null) return { ok: false, code: 'instance-not-found' };
  let components: readonly AnyComponent[];
  if (path.length === 0) {
    components = project.components ?? [];
  } else {
    const defName = resolveInstancePath(project, path);
    if (defName === null) return { ok: false, code: 'instance-not-found' };
    components = getDef(project, defName)?.components ?? [];
  }
  for (const c of components) {
    const kind = kindOf(c, role);
    if (kind && c.target[0] === target[0] && c.target[1] === target[1]) {
      return {
        ok: true,
        target: { instance, target: [target[0], target[1]], kind },
      };
    }
  }
  return { ok: false, code: NOT_FOUND[role] };
}
