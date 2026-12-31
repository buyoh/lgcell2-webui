import type { ConsoleComponentJson, ConsoleJson } from 'lgcell2-core';
import {
  checkComponentRect,
  clampRect,
  isPositiveFinite,
  type Vec2,
} from '../utils/console-geometry';
import type { ConsoleComponentOf, ConsoleLightShape } from '../types/console';
import {
  DEFAULT_CONSOLE_LIGHT_SHAPE,
  describeComponent,
} from '../utils/console-kind-defs';

/*
 * コンソールのレイアウトの編集操作。すべて ConsoleJson を受け取り新しい ConsoleJson を返す純粋関数。
 * 部品は components の添字で指す（部品に webui 独自の ID を付けない。保存形式を増やさないため）。
 * 並べ替え・追加は新しい添字を返し、選択はそれに追従する。
 * 末尾の withLabel・withShape は部品単位の組み立て（既定値のキーを消す規則をまとめる）
 */

export type EditResult =
  | { ok: true; layout: ConsoleJson }
  | { ok: false; reason: string };

/** 矩形の検証の理由（Inspector の確定・ビューポートの変更で出す） */
const RECT_REASON: Record<
  NonNullable<ReturnType<typeof checkComponentRect>>,
  string
> = {
  'invalid-console-component-rect':
    '位置は 0 以上、大きさは正の数にしてください',
  'console-component-out-of-viewport': 'ビューポートからはみ出します',
};

function componentsOf(layout: ConsoleJson): ConsoleComponentJson[] {
  return layout.components ?? [];
}

function withComponents(
  layout: ConsoleJson,
  components: ConsoleComponentJson[]
): ConsoleJson {
  return { ...layout, components };
}

/** 末尾（最前面）に足す。位置・大きさはビューポートに収める */
export function addComponent(
  layout: ConsoleJson,
  component: ConsoleComponentJson
): { layout: ConsoleJson; index: number } {
  const rect = clampRect(layout.viewport, component);
  const components = [...componentsOf(layout), { ...component, ...rect }];
  return {
    layout: withComponents(layout, components),
    index: components.length - 1,
  };
}

/** index の部品を next に置き換える（Inspector の確定・ドラッグの確定）。矩形が制約に反するなら拒否する */
export function updateComponent(
  layout: ConsoleJson,
  index: number,
  next: ConsoleComponentJson
): EditResult {
  const components = componentsOf(layout);
  if (!components[index]) return { ok: false, reason: '部品がありません' };
  const problem = checkComponentRect(layout.viewport, next.pos, next.size);
  if (problem) return { ok: false, reason: RECT_REASON[problem] };
  return {
    ok: true,
    layout: withComponents(
      layout,
      components.map((c, i) => (i === index ? next : c))
    ),
  };
}

/** index の部品を消す */
export function removeComponent(
  layout: ConsoleJson,
  index: number
): ConsoleJson {
  return withComponents(
    layout,
    componentsOf(layout).filter((_, i) => i !== index)
  );
}

/** 重なり順の変更先 */
export type ReorderTarget = 'front' | 'back' | 'forward' | 'backward';

/** 重なり順（配列の順。後ろが上）を変える。動かした部品の新しい添字を返す */
export function reorderComponent(
  layout: ConsoleJson,
  index: number,
  to: ReorderTarget
): { layout: ConsoleJson; index: number } {
  const components = componentsOf(layout);
  const last = components.length - 1;
  if (index < 0 || index > last) return { layout, index };
  const target =
    to === 'front'
      ? last
      : to === 'back'
        ? 0
        : to === 'forward'
          ? Math.min(last, index + 1)
          : Math.max(0, index - 1);
  if (target === index) return { layout, index };
  const rest = components.filter((_, i) => i !== index);
  rest.splice(target, 0, components[index]);
  return { layout: withComponents(layout, rest), index: target };
}

/**
 * ビューポートを変える。正の有限の数でなければ、またはいずれかの部品がはみ出すなら拒否する
 * （部品を黙って動かさない）
 */
export function setViewport(layout: ConsoleJson, size: Vec2): EditResult {
  if (!size.every(isPositiveFinite)) {
    return { ok: false, reason: '幅・高さは正の数にしてください' };
  }
  const outside: string[] = [];
  const invalid: string[] = [];
  componentsOf(layout).forEach((c, i) => {
    const problem = checkComponentRect(size, c.pos, c.size);
    if (problem === 'console-component-out-of-viewport') {
      outside.push(describeComponent(i, c));
    } else if (problem === 'invalid-console-component-rect') {
      invalid.push(describeComponent(i, c));
    }
  });
  // 位置・大きさがもともと不正な部品は、ビューポートを変えても直らないので別の文言にする
  if (invalid.length > 0) {
    return {
      ok: false,
      reason: `位置・大きさが不正な部品があります: ${invalid.join('、')}`,
    };
  }
  if (outside.length > 0) {
    return {
      ok: false,
      reason: `はみ出す部品があります: ${outside.join('、')}`,
    };
  }
  return { ok: true, layout: { ...layout, viewport: [size[0], size[1]] } };
}

/** 表示用の名前を変える。空なら title のキーを消す（表示はコンソール名になる） */
export function setTitle(layout: ConsoleJson, title: string): ConsoleJson {
  const next = { ...layout };
  if (title === '') delete next.title;
  else next.title = title;
  return next;
}

/** 部品のラベルを変える。空なら label のキーを消す */
export function withLabel<T extends ConsoleComponentJson>(
  component: T,
  label: string
): T {
  const next = { ...component };
  if (label === '') delete next.label;
  else next.label = label;
  return next;
}

/** ライトの形を変える。既定の形（円）なら shape のキーを消す */
export function withShape(
  component: ConsoleComponentOf<'light'>,
  shape: ConsoleLightShape
): ConsoleComponentOf<'light'> {
  const next = { ...component };
  if (shape === DEFAULT_CONSOLE_LIGHT_SHAPE) delete next.shape;
  else next.shape = shape;
  return next;
}
