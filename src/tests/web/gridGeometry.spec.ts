import {
  DEFAULT_CELL_SIZE,
  cellCenter,
  getVisibleGridRange,
  gridToSvg,
  posKey,
  svgToGrid,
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

  describe('svgToGrid', () => {
    it('SVG 座標をグリッド座標に変換する', () => {
      // gridToSvg(3, 5, 1, 2) => { x: 2 * 60, y: 3 * 60 } = { x: 120, y: 180 }
      // svgToGrid(120, 180, 1, 2) => { gx: 3, gy: 5 }
      expect(svgToGrid(120, 180, 1, 2)).toEqual({ gx: 3, gy: 5 });
    });

    it('セル内の任意の位置を正しく変換する', () => {
      // セル(3,5)のSVG左上: 120, 180 → セル内中心: 150, 210
      expect(svgToGrid(150, 210, 1, 2)).toEqual({ gx: 3, gy: 5 });
    });

    it('カスタム cellSize で変換する', () => {
      const cs = 40;
      // gridToSvg(2, 3, 0, 0, 40) => { x: 80, y: 120 }
      expect(svgToGrid(80, 120, 0, 0, cs)).toEqual({ gx: 2, gy: 3 });
    });
  });
});
