import { describe, it, expect } from 'vitest';
import {
  DEFAULT_CELL_SIZE,
  MAX_CELL_SIZE,
  MIN_CELL_SIZE,
  cellCenter,
  clampCellSize,
  getVisibleGridRange,
  gridToSvg,
  posKey,
  svgToGrid,
} from '../../../web/utils/gridGeometry';

describe('gridGeometry', () => {
  describe('posKey', () => {
    it('座標を "x,y" 形式の文字列に変換する', () => {
      expect(posKey(3, 5)).toBe('3,5');
    });

    it('負の座標も正しく変換する', () => {
      expect(posKey(-1, -2)).toBe('-1,-2');
    });

    it('0,0 を正しく変換する', () => {
      expect(posKey(0, 0)).toBe('0,0');
    });
  });

  it('gridToSvg はグリッド座標を絶対 SVG 座標へ変換する', () => {
    expect(gridToSvg(3, 5)).toEqual({
      x: 3 * DEFAULT_CELL_SIZE,
      y: 5 * DEFAULT_CELL_SIZE,
    });
  });

  it('gridToSvg は負のグリッド座標も正しく変換する', () => {
    expect(gridToSvg(-2, -3)).toEqual({
      x: -2 * DEFAULT_CELL_SIZE,
      y: -3 * DEFAULT_CELL_SIZE,
    });
  });

  it('cellCenter はセル中心座標を返す', () => {
    expect(cellCenter(4, 6)).toEqual({
      cx: 4 * DEFAULT_CELL_SIZE + DEFAULT_CELL_SIZE / 2,
      cy: 6 * DEFAULT_CELL_SIZE + DEFAULT_CELL_SIZE / 2,
    });
  });

  it('getVisibleGridRange は offset と viewport サイズから描画範囲を計算する', () => {
    expect(
      getVisibleGridRange({ x: 130, y: 75 }, { width: 180, height: 120 })
    ).toEqual({
      startGx: 1,
      startGy: 0,
      visibleCols: 6,
      visibleRows: 5,
    });
  });

  describe('svgToGrid', () => {
    it('SVG 座標をグリッド座標に変換する', () => {
      // gridToSvg(3, 5) => { x: 3 * 60, y: 5 * 60 } = { x: 180, y: 300 }
      // svgToGrid(180, 300) => { gx: 3, gy: 5 }
      expect(svgToGrid(180, 300)).toEqual({ gx: 3, gy: 5 });
    });

    it('セル内の任意の位置を正しく変換する', () => {
      // セル(3,5)のSVG左上: 180, 300 → セル内中心: 210, 330
      expect(svgToGrid(210, 330)).toEqual({ gx: 3, gy: 5 });
    });

    it('カスタム cellSize で変換する', () => {
      const cs = 40;
      // gridToSvg(2, 3, 40) => { x: 80, y: 120 }
      expect(svgToGrid(80, 120, cs)).toEqual({ gx: 2, gy: 3 });
    });

    it('負の SVG 座標を負のグリッド座標に変換する', () => {
      // gridToSvg(-2, -3) => { x: -120, y: -180 }
      expect(svgToGrid(-120, -180)).toEqual({ gx: -2, gy: -3 });
    });
  });

  describe('clampCellSize', () => {
    it('範囲内の値はそのまま返す', () => {
      expect(clampCellSize(60)).toBe(60);
    });

    it('範囲外の値は下限・上限に収める', () => {
      expect(clampCellSize(1)).toBe(MIN_CELL_SIZE);
      expect(clampCellSize(1000)).toBe(MAX_CELL_SIZE);
    });

    it('有限値でなければ null を返す', () => {
      expect(clampCellSize(NaN)).toBeNull();
      expect(clampCellSize(Infinity)).toBeNull();
    });
  });
});
