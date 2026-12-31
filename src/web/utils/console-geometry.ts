/*
 * コンソールの幾何（画面に依存しない計算）。座標・大きさの単位はコンソールの単位（ビューポートと同じ抽象的な長さ）。
 * 描画は SVG の viewBox = ビューポート・preserveAspectRatio="xMidYMid meet" で行い、
 * 仕様の「倍率 s = min(W / 幅, H / 高さ) で一様に拡大縮小し、中央に置く」と同じ結果にする
 */

import type { ConsoleLightShape } from '../types/console';

/** 部品の最小の大きさ（コンソールの単位。tokens ではない） */
export const MIN_CONSOLE_COMPONENT_SIZE = 0.25;

/** ウィンドウの中身を描く領域のセル数（列数 × 行数）の上限。超えたら中身を描かない（タブが固まらないため） */
export const MAX_WINDOW_CELLS = 4096;

/** スナップの刻みの選択肢。null はスナップしない */
export const SNAP_STEPS = [0.25, 0.5, 1, null] as const;
export type SnapStep = (typeof SNAP_STEPS)[number];
export const DEFAULT_SNAP_STEP: SnapStep = 0.5;

/** スナップしないときの矢印キーの移動量 */
export const KEY_STEP_WITHOUT_SNAP = 0.1;

/** 端の許容誤差の比（core と同じ。軸ごとにビューポートの幅・高さ × この値） */
const EPSILON_RATIO = 1e-9;

/** 丸めの桁（実数の和の誤差 0.1 + 0.2 のような値を残さない） */
const DECIMALS = 1e6;

export type Vec2 = [number, number];

/** 部品の矩形 */
export interface ConsoleRect {
  pos: Vec2;
  size: Vec2;
}

/** リサイズのハンドル（4 隅と 4 辺） */
export type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export const RESIZE_HANDLES: readonly ResizeHandle[] = [
  'nw',
  'n',
  'ne',
  'e',
  'se',
  's',
  'sw',
  'w',
];

/** 小数 6 桁に丸める */
export function round6(v: number): number {
  return Math.round(v * DECIMALS) / DECIMALS;
}

/** 刻みの倍数に丸める（null ならそのまま。どちらも小数 6 桁に丸める） */
export function snapValue(v: number, step: number | null): number {
  if (step === null) return round6(v);
  return round6(Math.round(v / step) * step);
}

/** 矢印キーで動かす量（刻み。スナップしないなら KEY_STEP_WITHOUT_SNAP） */
export function keyStep(step: SnapStep): number {
  return step ?? KEY_STEP_WITHOUT_SNAP;
}

/** 有限の正の数か */
export function isPositiveFinite(v: number): boolean {
  return Number.isFinite(v) && v > 0;
}

/** ビューポートが有限の正の数か */
export function isValidViewport(viewport: readonly number[]): boolean {
  return viewport.every(isPositiveFinite);
}

/**
 * 部品の矩形が core の制約を満たすか。満たさなければ core のエラーコード。
 * pos は有限の 0 以上、size は有限の正、ビューポートの中（軸ごとに幅・高さ × 1e-9 まで端を超えてよい）
 */
export function checkComponentRect(
  viewport: Vec2,
  pos: Vec2,
  size: Vec2
):
  | 'invalid-console-component-rect'
  | 'console-component-out-of-viewport'
  | null {
  const posOk = pos.every((v) => Number.isFinite(v) && v >= 0);
  if (!posOk || !size.every(isPositiveFinite)) {
    return 'invalid-console-component-rect';
  }
  for (const axis of [0, 1] as const) {
    if (pos[axis] + size[axis] > viewport[axis] * (1 + EPSILON_RATIO)) {
      return 'console-component-out-of-viewport';
    }
  }
  return null;
}

/** 矩形をビューポートに収める。大きさは最小の大きさとビューポートの間に、位置はその大きさで収まる範囲に */
export function clampRect(viewport: Vec2, rect: ConsoleRect): ConsoleRect {
  const size = rect.size.map((v, axis) =>
    round6(Math.min(viewport[axis], Math.max(MIN_CONSOLE_COMPONENT_SIZE, v)))
  ) as Vec2;
  const pos = rect.pos.map((v, axis) =>
    round6(Math.min(viewport[axis] - size[axis], Math.max(0, v)))
  ) as Vec2;
  return { pos, size };
}

/**
 * 矩形を delta だけ動かし、ビューポートの中に収める（はみ出す分は止める）。
 * step があれば、移動後の位置を刻みの倍数に丸める
 */
export function moveRect(
  viewport: Vec2,
  rect: ConsoleRect,
  delta: Vec2,
  step: number | null = null
): ConsoleRect {
  const pos = rect.pos.map((v, axis) => {
    const moved = snapValue(v + delta[axis], step);
    return round6(
      Math.min(viewport[axis] - rect.size[axis], Math.max(0, moved))
    );
  }) as Vec2;
  return { pos, size: rect.size };
}

/**
 * ハンドルを delta だけ動かしたリサイズ。反対側の辺を固定し、ビューポートの端と最小の大きさで止める。
 * step があれば、動かす辺の位置を刻みの倍数に丸める
 */
export function resizeRect(
  viewport: Vec2,
  rect: ConsoleRect,
  handle: ResizeHandle,
  delta: Vec2,
  step: number | null = null
): ConsoleRect {
  const min = MIN_CONSOLE_COMPONENT_SIZE;
  const start: Vec2 = [...rect.pos];
  const end: Vec2 = [rect.pos[0] + rect.size[0], rect.pos[1] + rect.size[1]];
  const moves: [boolean, boolean][] = [
    // [始まりの辺を動かすか, 終わりの辺を動かすか]（x 軸・y 軸）
    [handle.includes('w'), handle.includes('e')],
    [handle.includes('n'), handle.includes('s')],
  ];
  for (const axis of [0, 1] as const) {
    const [moveStart, moveEnd] = moves[axis];
    if (moveStart) {
      const v = snapValue(start[axis] + delta[axis], step);
      start[axis] = Math.min(end[axis] - min, Math.max(0, v));
    }
    if (moveEnd) {
      const v = snapValue(end[axis] + delta[axis], step);
      end[axis] = Math.max(start[axis] + min, Math.min(viewport[axis], v));
    }
  }
  return {
    pos: [round6(start[0]), round6(start[1])],
    size: [round6(end[0] - start[0]), round6(end[1] - start[1])],
  };
}

/** 表示領域（getBoundingClientRect の値） */
export interface ClientRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * 画面の座標をコンソールの座標にする。表示領域の中で、倍率 s = min(W / 幅, H / 高さ) で拡大縮小し中央に置いた
 * ビューポートを基準にする（preserveAspectRatio="xMidYMid meet" と同じ）。表示領域が空なら null
 */
export function clientToConsole(
  rect: ClientRect,
  viewport: Vec2,
  clientX: number,
  clientY: number
): Vec2 | null {
  const scale = Math.min(rect.width / viewport[0], rect.height / viewport[1]);
  if (!isPositiveFinite(scale)) return null;
  const offsetX = (rect.width - viewport[0] * scale) / 2;
  const offsetY = (rect.height - viewport[1] * scale) / 2;
  return [
    (clientX - rect.left - offsetX) / scale,
    (clientY - rect.top - offsetY) / scale,
  ];
}

/** 画面のピクセルの長さを、コンソールの長さにする（倍率で割る）。表示領域が空なら null */
export function clientScale(rect: ClientRect, viewport: Vec2): number | null {
  const scale = Math.min(rect.width / viewport[0], rect.height / viewport[1]);
  return isPositiveFinite(scale) ? scale : null;
}

/** 点が矩形の中にあるか（端を含む） */
export function containsPoint(rect: ConsoleRect, point: Vec2): boolean {
  return (
    point[0] >= rect.pos[0] &&
    point[0] <= rect.pos[0] + rect.size[0] &&
    point[1] >= rect.pos[1] &&
    point[1] <= rect.pos[1] + rect.size[1]
  );
}

/** ウィンドウの領域（含む-含む）の列数・行数 */
export function regionSize(region: { min: Vec2; max: Vec2 }): Vec2 {
  return [region.max[0] - region.min[0] + 1, region.max[1] - region.min[1] + 1];
}

/** 新しい部品をビューポートの中央に置いたときの矩形（大きさはビューポートに収める） */
export function centeredRect(viewport: Vec2, size: Vec2): ConsoleRect {
  return clampRect(viewport, {
    pos: [(viewport[0] - size[0]) / 2, (viewport[1] - size[1]) / 2],
    size,
  });
}

// ===== 描画の寸法（画面のピクセル）。SVG の位置の計算に使うので SCSS ではなくここに置く =====

/** リサイズのハンドルの一辺（px） */
export const CONSOLE_HANDLE_PX = 8;
/** ラベルの文字の大きさの下限・上限（px）と、部品の高さに対する比 */
export const CONSOLE_LABEL_MIN_PX = 10;
export const CONSOLE_LABEL_MAX_PX = 20;
export const CONSOLE_LABEL_RATIO = 0.3;
/** 表示領域の大きさを測れないとき（初回の描画・jsdom）の倍率（px / コンソールの単位） */
export const CONSOLE_FALLBACK_SCALE = 40;
/** ボタンの角丸の、短い辺に対する比 */
export const CONSOLE_BUTTON_RADIUS_RATIO = 0.15;
/** ライトの灯りの、部品の矩形の内側の余白の、短い辺に対する比（各辺。円と長方形で共通） */
export const CONSOLE_LIGHT_INSET_RATIO = 0.05;
/** 宙に浮いた参照の斜線の間隔（px） */
export const CONSOLE_HATCH_PX = 8;
/** ボタンのフォーカスリングの、ボタンの外側への距離（px） */
export const CONSOLE_FOCUS_RING_OFFSET_PX = 3;

/** ライトの灯りの図形（コンソールの単位） */
export type ConsoleLightGeometry =
  | { shape: 'circle'; cx: number; cy: number; r: number }
  | { shape: 'rect'; x: number; y: number; width: number; height: number };

/**
 * ライトの灯りの図形。circle は矩形に内接する円、rect は矩形そのもの（core の仕様の描画規則 4）。
 * どちらも短い辺 × CONSOLE_LIGHT_INSET_RATIO だけ内側に縮める。
 * 短い辺の比にするのは、7 セグメントのような細長い長方形で短い辺が潰れないようにし、円と長方形の余白をそろえるため。
 * 長方形の角は丸めない（仕様の「矩形そのもの」）
 */
export function consoleLightGeometry(
  shape: ConsoleLightShape,
  pos: Vec2,
  size: Vec2
): ConsoleLightGeometry {
  const [x, y] = pos;
  const [w, h] = size;
  const inset = Math.min(w, h) * CONSOLE_LIGHT_INSET_RATIO;
  switch (shape) {
    case 'circle':
      return {
        shape,
        cx: x + w / 2,
        cy: y + h / 2,
        r: Math.min(w, h) / 2 - inset,
      };
    case 'rect':
      return {
        shape,
        x: x + inset,
        y: y + inset,
        width: w - 2 * inset,
        height: h - 2 * inset,
      };
    default: {
      const exhaustive: never = shape;
      return exhaustive;
    }
  }
}

/** 部品の高さに比例し、画面のピクセルで上限・下限を持つ文字の大きさ（コンソールの単位） */
export function labelFontSize(height: number, scale: number): number {
  const px = Math.min(
    CONSOLE_LABEL_MAX_PX,
    Math.max(CONSOLE_LABEL_MIN_PX, height * scale * CONSOLE_LABEL_RATIO)
  );
  return px / scale;
}

/**
 * 線分（セルの中心どうし。グリッド座標）が、領域（含む-含む。セル単位）の外接矩形と交わるか。
 * 両端が領域の外で横切る線分も交わるとする（Liang–Barsky のクリッピング）
 */
export function segmentIntersectsRegion(
  from: Vec2,
  to: Vec2,
  region: { min: Vec2; max: Vec2 }
): boolean {
  const lo: Vec2 = [region.min[0] - 0.5, region.min[1] - 0.5];
  const hi: Vec2 = [region.max[0] + 0.5, region.max[1] + 0.5];
  let t0 = 0;
  let t1 = 1;
  for (const axis of [0, 1] as const) {
    const d = to[axis] - from[axis];
    for (const [p, q] of [
      [-d, from[axis] - lo[axis]],
      [d, hi[axis] - from[axis]],
    ]) {
      if (p === 0) {
        if (q < 0) return false;
        continue;
      }
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 > t1) return false;
    }
  }
  return true;
}
