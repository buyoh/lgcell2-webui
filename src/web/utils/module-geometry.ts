import type { DefJson, ModuleJson } from 'lgcell2-core';
import type { GridBounds, Pos } from '../types/circuit';

/*
 * モジュール・定義の座標計算（画面に依存しない純粋関数）。
 * モジュールの箱・ポート座標・定義の帯を、ここに 1 か所にまとめる。
 */

/**
 * モジュールの形。入力列と出力列の先頭セル（親回路の座標）で表す。
 * ポート列制約により、列は先頭から y が 1 ずつ増えるので、先頭とポート数で全ポートが決まる
 */
export interface ModuleLayout {
  inTop: Pos;
  outTop: Pos;
}

/** モジュールのポート座標（ModuleJson の in / out と同じ形） */
export interface ModulePorts {
  in: [number, number][];
  out: [number, number][];
}

/** 座標の辞書順 (x, y) の比較。core のセルの処理順と同じ */
export function comparePos(a: Pos, b: Pos): number {
  return a.x !== b.x ? a.x - b.x : a.y - b.y;
}

/** [x, y] を Pos にする */
export function toPos([x, y]: [number, number]): Pos {
  return { x, y };
}

/** モジュールの現在の形。in / out が空のモジュール（読み込んだ JSON など）は null */
export function layoutOf(
  m: Pick<ModuleJson, 'in' | 'out'>
): ModuleLayout | null {
  if (m.in.length === 0 || m.out.length === 0) return null;
  return { inTop: toPos(m.in[0]), outTop: toPos(m.out[0]) };
}

/** 先頭 top から count 個の、y が 1 ずつ増える列 */
export function portColumn(top: Pos, count: number): [number, number][] {
  return Array.from({ length: count }, (_, i): [number, number] => [
    top.x,
    top.y + i,
  ]);
}

/** 定義のポート数と形から、モジュールの in / out を作る */
export function portsFromLayout(
  def: Pick<DefJson, 'in' | 'out'>,
  layout: ModuleLayout
): ModulePorts {
  return {
    in: portColumn(layout.inTop, def.in.length),
    out: portColumn(layout.outTop, def.out.length),
  };
}

/**
 * 配置の形。アンカー（クリックしたセル）を入力列の先頭とし、出力列を右へ width だけ離す。上端を揃える
 */
export function placementLayout(anchor: Pos, width: number): ModuleLayout {
  return { inTop: anchor, outTop: { x: anchor.x + width, y: anchor.y } };
}

/**
 * モジュールの箱。入力列の x から出力列の x まで、両列の y の範囲を覆う矩形。
 * ポートが 1 つもなければ null
 */
export function moduleBox(
  m: Pick<ModuleJson, 'in' | 'out'>
): GridBounds | null {
  const ports = [...m.in, ...m.out];
  if (ports.length === 0) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ports) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY };
}

/** 定義の帯。in / out が空の側は境界なし（undefined） */
export interface Band {
  /** 入力列の最後のポート（これより辞書順で後ろ） */
  after?: Pos;
  /** 出力列の最初のポート（これより辞書順で前） */
  before?: Pos;
}

/**
 * 定義の帯（仕様: すべての in より後ろ、すべての out より前）。
 * ポート列は y 昇順なので、「すべての in より後ろ」は「in の最後より後ろ」、
 * 「すべての out より前」は「out の最初より前」と同じになる
 */
export function bandOf(def: Pick<DefJson, 'in' | 'out'>): Band {
  const band: Band = {};
  if (def.in.length > 0) band.after = toPos(def.in[def.in.length - 1]);
  if (def.out.length > 0) band.before = toPos(def.out[0]);
  return band;
}

/** pos が帯の中（after < pos < before）にあるか */
export function isInsideBand(band: Band, pos: Pos): boolean {
  if (band.after && comparePos(pos, band.after) <= 0) return false;
  if (band.before && comparePos(pos, band.before) >= 0) return false;
  return true;
}

/**
 * 帯の外を、可視範囲 visible で切り取った矩形の列にする（最大 4 つ）。
 * 入力列 x=a（最後の y=q）、出力列 x=b（最初の y=r）のとき、帯の外は
 * x < a、x = a かつ y ≤ q、x = b かつ y ≥ r、x > b の 4 つ。
 * セルごとに判定しないので、描画する要素の数は可視セル数によらない
 */
export function bandOutsideRects(
  band: Band,
  visible: GridBounds
): GridBounds[] {
  const candidates: GridBounds[] = [];
  if (band.after) {
    const { x: a, y: q } = band.after;
    candidates.push({
      minX: visible.minX,
      maxX: a - 1,
      minY: visible.minY,
      maxY: visible.maxY,
    });
    candidates.push({ minX: a, maxX: a, minY: visible.minY, maxY: q });
  }
  if (band.before) {
    const { x: b, y: r } = band.before;
    candidates.push({ minX: b, maxX: b, minY: r, maxY: visible.maxY });
    candidates.push({
      minX: b + 1,
      maxX: visible.maxX,
      minY: visible.minY,
      maxY: visible.maxY,
    });
  }
  const rects: GridBounds[] = [];
  for (const c of candidates) {
    const clipped: GridBounds = {
      minX: Math.max(c.minX, visible.minX),
      maxX: Math.min(c.maxX, visible.maxX),
      minY: Math.max(c.minY, visible.minY),
      maxY: Math.min(c.maxY, visible.maxY),
    };
    if (clipped.minX <= clipped.maxX && clipped.minY <= clipped.maxY) {
      rects.push(clipped);
    }
  }
  return rects;
}
