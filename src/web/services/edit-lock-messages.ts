/*
 * 編集・操作を拒否した理由の文言。store（状態）と部品に散らさず 1 か所に置き、
 * hooks と components の両方から読めるよう services に置く（problem-messages.ts と同じ）
 */

/** 編集・操作を拒否した理由（disabled の title・ErrorPopup に出す） */
export const EDIT_LOCK_MESSAGES = {
  /** シミュレーション中（実行中・一時停止中）の編集 */
  simulation:
    'シミュレーション中は編集できません（stop で停止すると編集できます）',
  /** シミュレーション中にプロジェクトを開く・新規作成する */
  simulationOpen: 'シミュレーション中は開けません（stop で停止すると開けます）',
  /** インスタンスタブ（読み取り専用）の編集 */
  readOnlyInstance: 'インスタンスは読み取り専用です',
  /** コンソールのタブがアクティブなときの、グリッドの編集グループ */
  consoleTab: 'コンソールの編集はタブの中のツールで行います',
} as const;
