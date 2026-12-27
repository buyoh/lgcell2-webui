import type { ComponentKind } from '../types/circuit';

/**
 * コンポーネントの日本語の名前（エラーの文言用。buttonCellError が使う）。
 * services から使うので components/ ではなくここに置く（services が components に依存しないように）
 */
export const COMPONENT_NAME_JA: Record<ComponentKind, string> = {
  generator: 'ジェネレータ',
  tester: 'テスター',
  toggle_btn: 'トグルボタン',
  pulse_btn: 'パルスボタン',
  push_btn: 'プッシュボタン',
  cell_light: 'ライト',
  rand_in: 'ランダム入力',
  clock: 'クロック',
  cell_color3_light: 'カラーライト',
};
