import type { MarkerKind } from '../types/circuit';

/** 目印の表示名（グリッドの <title>） */
export const MARKER_LABEL: Record<MarkerKind, string> = {
  generator: 'Generator',
  tester: 'Tester',
  rand_in: 'Random',
  clock: 'Clock',
  cell_color3_light: 'Color light',
};

/**
 * 目印の略号（showLabels のとき目印の上に描く）。cell_color3_light は文字を描かないので null。
 * ボタンの略号（T / P / H）と重ならないものを選ぶ。rand_in に R を使わないのは cell_color3_light の R の端子と紛れるため
 */
export const MARKER_ABBREVIATION: Record<MarkerKind, string | null> = {
  generator: 'G',
  tester: 'V',
  rand_in: '?',
  clock: 'C',
  cell_color3_light: null,
};
