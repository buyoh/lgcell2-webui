import {
  CELL_SIZE,
  cellCenter,
  getVisibleGridRange,
  gridToSvg,
} from '../../web/utils/gridGeometry';

describe('gridGeometry', () => {
  it('gridToSvg はグリッド座標を絶対SVG座標へ変換する', () => {
    expect(gridToSvg(3, 5)).toEqual({
      x: 3 * CELL_SIZE,
      y: 5 * CELL_SIZE,
    });
  });

  it('gridToSvg は負のグリッド座標も正しく変換する', () => {
    expect(gridToSvg(-2, -1)).toEqual({
      x: -2 * CELL_SIZE,
      y: -1 * CELL_SIZE,
    });
  });

  it('cellCenter はセル中心の絶対SVG座標を返す', () => {
    expect(cellCenter(4, 6)).toEqual({
      cx: 4 * CELL_SIZE + CELL_SIZE / 2,
      cy: 6 * CELL_SIZE + CELL_SIZE / 2,
    });
  });

  it('getVisibleGridRange は offset と viewport サイズから絶対グリッド範囲を計算する', () => {
    expect(
      getVisibleGridRange(
        { x: 130, y: 75 },
        { width: 180, height: 120 }
      )
    ).toEqual({
      startGx: 1,
      startGy: 0,
      visibleCols: 6,
      visibleRows: 5,
    });
  });
});