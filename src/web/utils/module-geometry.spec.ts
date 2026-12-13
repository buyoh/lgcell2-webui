import { describe, it, expect } from 'vitest';
import {
  bandOf,
  bandOutsideRects,
  isInsideBand,
  moduleBox,
} from './module-geometry';

describe('bandOf / isInsideBand', () => {
  // 入力列 x=0（y=0〜1）、出力列 x=3（y=0〜1）
  const band = bandOf({
    in: [
      [0, 0],
      [0, 1],
    ],
    out: [
      [3, 0],
      [3, 1],
    ],
  });
  const inside = (x: number, y: number) => isInsideBand(band, { x, y });

  it('入力列 x=0 では、最後のポートより下（y ≥ 2）だけが帯の中', () => {
    expect(inside(0, 2)).toBe(true);
    expect(inside(0, 100)).toBe(true);
    expect(inside(0, 1)).toBe(false);
    expect(inside(0, 0)).toBe(false);
    expect(inside(0, -1)).toBe(false);
  });

  it('列の間（x=1, 2）はすべて帯の中', () => {
    for (const y of [-100, -1, 0, 1, 2, 100]) {
      expect(inside(1, y)).toBe(true);
      expect(inside(2, y)).toBe(true);
    }
  });

  it('出力列 x=3 では、最初のポートより上（y ≤ -1）だけが帯の中', () => {
    expect(inside(3, -1)).toBe(true);
    expect(inside(3, -100)).toBe(true);
    expect(inside(3, 0)).toBe(false);
    expect(inside(3, 2)).toBe(false);
  });

  it('入力列より左・出力列より右は帯の外', () => {
    expect(inside(-1, 5)).toBe(false);
    expect(inside(4, -5)).toBe(false);
  });

  it('in が空なら左の境界がなく、out が空なら右の境界がない', () => {
    const noIn = bandOf({ in: [], out: [[3, 0]] });
    expect(isInsideBand(noIn, { x: -100, y: 0 })).toBe(true);
    expect(isInsideBand(noIn, { x: 3, y: 0 })).toBe(false);
    const noOut = bandOf({ in: [[0, 0]], out: [] });
    expect(isInsideBand(noOut, { x: 100, y: 0 })).toBe(true);
    expect(isInsideBand(noOut, { x: 0, y: 0 })).toBe(false);
    expect(isInsideBand(bandOf({ in: [], out: [] }), { x: 0, y: 0 })).toBe(
      true
    );
  });
});

describe('bandOutsideRects', () => {
  const visible = { minX: -2, maxX: 5, minY: -3, maxY: 4 };

  it('入力列・出力列の両方があれば 4 つの矩形を可視範囲で切り取る', () => {
    const band = bandOf({
      in: [
        [0, 0],
        [0, 1],
      ],
      out: [[3, 0]],
    });
    expect(bandOutsideRects(band, visible)).toEqual([
      { minX: -2, maxX: -1, minY: -3, maxY: 4 },
      { minX: 0, maxX: 0, minY: -3, maxY: 1 },
      { minX: 3, maxX: 3, minY: 0, maxY: 4 },
      { minX: 4, maxX: 5, minY: -3, maxY: 4 },
    ]);
  });

  it('矩形の各セルは帯の外、それ以外の可視セルは帯の中', () => {
    const band = bandOf({ in: [[0, 2]], out: [[4, -1]] });
    const rects = bandOutsideRects(band, visible);
    for (let x = visible.minX; x <= visible.maxX; x++) {
      for (let y = visible.minY; y <= visible.maxY; y++) {
        const covered = rects.some(
          (r) => x >= r.minX && x <= r.maxX && y >= r.minY && y <= r.maxY
        );
        expect(covered).toBe(!isInsideBand(band, { x, y }));
      }
    }
  });

  it('in が空なら右の 2 つ、out が空なら左の 2 つだけ', () => {
    expect(
      bandOutsideRects(bandOf({ in: [], out: [[3, 0]] }), visible)
    ).toEqual([
      { minX: 3, maxX: 3, minY: 0, maxY: 4 },
      { minX: 4, maxX: 5, minY: -3, maxY: 4 },
    ]);
    expect(
      bandOutsideRects(bandOf({ in: [[0, 0]], out: [] }), visible)
    ).toEqual([
      { minX: -2, maxX: -1, minY: -3, maxY: 4 },
      { minX: 0, maxX: 0, minY: -3, maxY: 0 },
    ]);
  });

  it('可視範囲の外の矩形は返さない', () => {
    const band = bandOf({ in: [[-10, 0]], out: [[10, 0]] });
    expect(bandOutsideRects(band, visible)).toEqual([]);
  });
});

describe('moduleBox', () => {
  it('入力列の x から出力列の x まで、両列の y の範囲を覆う', () => {
    expect(
      moduleBox({
        in: [
          [2, 0],
          [2, 1],
        ],
        out: [
          [6, 1],
          [6, 2],
          [6, 3],
        ],
      })
    ).toEqual({ minX: 2, maxX: 6, minY: 0, maxY: 3 });
  });

  it('片側だけのモジュールはその列だけを覆い、ポートがなければ null', () => {
    expect(moduleBox({ in: [[1, 1]], out: [] })).toEqual({
      minX: 1,
      maxX: 1,
      minY: 1,
      maxY: 1,
    });
    expect(moduleBox({ in: [], out: [] })).toBeNull();
  });
});
