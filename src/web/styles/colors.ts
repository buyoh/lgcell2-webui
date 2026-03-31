/**
 * SVG 描画用の色定数。
 * 正規の色定義は _colors.scss を参照。値を変更する場合は両方を同期すること。
 */
export const COLOR = {
  positive:     '#2196f3', // 正（青）：ポジティブワイヤ・矢頭
  negative:     '#e74c3c', // 負（赤）：ネガティブワイヤ・矢頭
  cellActive:   '#ffffff', // アクティブセル fill
  cellInactive: '#cccccc', // 非アクティブセル fill
  cellSelected: '#ffd700', // 選択ハイライト stroke（金）
  cellStroke:   '#333333', // 通常セル stroke
  coordLabel:   '#666666', // 座標ラベル fill
} as const;
