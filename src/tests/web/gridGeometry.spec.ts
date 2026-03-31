import {
  DEFAULT_CELL_SIZE,
  cellCenter,
  getVisibleGridRange,
  gridToSvg,
  posKey,
} from '../../web/utils/gridGeometry';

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

  it('gridToSvg は bounds 原点を基準に SVG 座標へ変換する', () => {
    expect(gridToSvg(3, 5, 1, 2)).toEqual({
      x: 2 * DEFAULT_CELL_SIZE,
      y: 3 * DEFAULT_CELL_SIZE,
    });
  });

  it('cellCenter はセル中心座標を返す', () => {
    expect(cellCenter(4, 6, 2, 3)).toEqual({
      cx: 2 * DEFAULT_CELL_SIZE + DEFAULT_CELL_SIZE / 2,
      cy: 3 * DEFAULT_CELL_SIZE + DEFAULT_CELL_SIZE / 2,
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