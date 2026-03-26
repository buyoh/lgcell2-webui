import {
  CELL_SIZE,
  cellCenter,
  getVisibleGridRange,
  gridToSvg,
} from '../../web/utils/gridGeometry';

describe('gridGeometry', () => {
  it('gridToSvg は bounds 原点を基準に SVG 座標へ変換する', () => {
    expect(gridToSvg(3, 5, 1, 2)).toEqual({
      x: 2 * CELL_SIZE,
      y: 3 * CELL_SIZE,
    });
  });

  it('cellCenter はセル中心座標を返す', () => {
    expect(cellCenter(4, 6, 2, 3)).toEqual({
      cx: 2 * CELL_SIZE + CELL_SIZE / 2,
      cy: 3 * CELL_SIZE + CELL_SIZE / 2,
    });
  });

  it('getVisibleGridRange は offset と viewport サイズから描画範囲を計算する', () => {
    expect(
      getVisibleGridRange(
        { x: 130, y: 75 },
        { width: 180, height: 120 },
        { minX: -2, minY: 4 }
      )
    ).toEqual({
      startGx: -1,
      startGy: 4,
      visibleCols: 6,
      visibleRows: 5,
    });
  });
});