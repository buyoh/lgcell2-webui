import type { ButtonKind, UiPartKind } from '../types/circuit';

/** UI パーツの表示名（ツールバーの選択肢・グリッドの title） */
export const UI_PART_LABEL: Record<UiPartKind, string> = {
  toggle_btn: 'Toggle',
  pulse_btn: 'Pulse',
  push_btn: 'Push',
  cell_light: 'Light',
};

/** ボタンの略号（グリッドのボタンの上に描く） */
export const BUTTON_ABBREVIATION: Record<ButtonKind, string> = {
  toggle_btn: 'T',
  pulse_btn: 'P',
  push_btn: 'H',
};
