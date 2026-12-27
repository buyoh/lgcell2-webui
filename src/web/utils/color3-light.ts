/*
 * cell_color3_light の 3 端子（R・G・B）の値 → 色の番号。
 * core の仕様: 色の番号は R*4 + G*2 + B。推奨の表示色は 0 黒、1 青、2 緑、3 シアン、4 赤、5 マゼンタ、6 黄、7 白
 */

/** 色の番号（0〜7） */
export type Color3Index = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const COLOR3_INDICES: readonly Color3Index[] = [0, 1, 2, 3, 4, 5, 6, 7];

/** 色の名前（aria-label などの表示用） */
export const COLOR3_NAME: Record<Color3Index, string> = {
  0: '黒',
  1: '青',
  2: '緑',
  3: 'シアン',
  4: '赤',
  5: 'マゼンタ',
  6: '黄',
  7: '白',
};

/** 3 端子の値から色の番号を求める */
export function color3Of(r: boolean, g: boolean, b: boolean): Color3Index {
  return ((r ? 4 : 0) + (g ? 2 : 0) + (b ? 1 : 0)) as Color3Index;
}

/** cell_color3_light の 3 端子（R・G・B）の座標。左上が R */
export function color3TerminalCells(x: number, y: number): [number, number][] {
  return [
    [x, y],
    [x + 1, y],
    [x, y + 1],
  ];
}

/** cell_color3_light の右下（端子のないマス）の座標 */
export function color3BlankCell(x: number, y: number): [number, number] {
  return [x + 1, y + 1];
}
