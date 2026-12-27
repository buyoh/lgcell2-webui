/** core のエラーコード → 表示用の日本語メッセージ */
const PROBLEM_MESSAGES: Readonly<Record<string, string>> = {
  'self-loop': '自分自身へのワイヤがあります',
  'duplicate-wire': '同じセルの間にワイヤが 2 本あります',
  'input-target-has-incoming-wires':
    '入力コンポーネントの出力先にワイヤが入っています',
  'sub-circuit-not-found': '存在しない定義を参照しています',
  'circular-dependency': '定義が循環して参照されています',
  'sub-input-count-mismatch': 'モジュールのポート数が定義と一致しません',
  'sub-output-count-mismatch': 'モジュールのポート数が定義と一致しません',
  'invalid-module-name': 'インスタンス名が空か、/ を含みます',
  'duplicate-module-name': '同じインスタンス名のモジュールがあります',
  'port-column-invalid': 'ポートが縦 1 列に連続して並んでいません',
  'module-output-before-input': '出力ポート列が入力ポート列より右にありません',
  'sub-output-before-sub-input': '出力ポート列が入力ポート列より右にありません',
  'sub-cell-outside-band':
    'セルが入力ポート列と出力ポート列の間（帯）にありません',
  'module-output-has-incoming-wires':
    'モジュールの出力ポートにワイヤが入っています',
  'module-output-is-input-target':
    'モジュールの出力ポートが入力コンポーネントの出力先です',
  'duplicate-module-output': '2 つのモジュールの出力ポートが重なっています',
  'sub-input-has-incoming-wires': '入力ポートにワイヤが入っています',
  'module-port-empty': '入力・出力ポートのどちらかがない定義を配置しています',
  'expansion-limit-exceeded': '展開後の回路が大きすぎます',
  'nesting-depth-limit-exceeded': '展開後の回路が大きすぎます',
  'duplicate-input-target': '同じセルに入力コンポーネントが 2 つあります',
  'duplicate-output-target':
    '同じセルに同じ種類の出力コンポーネントが 2 つあります',
  'button-on-def-port': '定義のポートにボタンは置けません',
  'unnamed-instance-with-ui-component':
    'UI パーツを持つ定義のモジュールには名前が必要です',
  // generator / tester / rand_in / clock / cell_color3_light（webui のグリッドでは目印として描く）
  'empty-generator-pattern': 'ジェネレータのパターンが空です',
  'invalid-pattern-char': 'ジェネレータのパターンに 0 / 1 以外の文字があります',
  'empty-tester-pattern': 'テスターの期待値が空です',
  'invalid-expected-pattern-char':
    'テスターの期待値に 0 / 1 / x 以外の文字があります',
  'duplicate-instance-output-target':
    '同じインスタンスの同じセルにテスターが 2 つあります',
  'instance-cell-not-found': 'テスターが指すセルがインスタンスにありません',
  'color-light-out-of-range': 'カラーライトの位置が範囲外です',
  'display-footprint-overlap': 'ライトどうしが重なっています',
  'color-light-blank-occupied': 'カラーライトの右下のマスにセルがあります',
  'random-input-on-def-port': '定義のポートにランダム入力は置けません',
  'clock-on-def-port': '定義のポートにクロックは置けません',
  // 回路の問題としては tester が出す。コンソールの同じコードは console-validator が自分で文言を組み立てる
  'instance-not-found': 'テスターが指すインスタンスがありません',
  // コンソール（webui の console-validator が使う。instance-not-found は回路のエラーと同じコードなので、
  // コンソール用の文言は console-validator が組み立てる）
  'invalid-console-name': 'コンソール名が空です',
  'duplicate-console-name': '同じ名前のコンソールがあります',
  'invalid-console-viewport': 'ビューポートの幅・高さが正の数ではありません',
  'invalid-console-component-rect':
    '位置が 0 未満か、大きさが正の数ではありません',
  'console-component-out-of-viewport': 'ビューポートからはみ出しています',
  'invalid-console-window-region': '領域の min が max を超えています',
  'console-target-not-button': '参照先がボタンではありません',
  'console-target-not-light': '参照先がライトではありません',
  'console-button-light-not-light': '表示に使うライトがライトではありません',
};

/** コードから表示用のメッセージを作る。表にないコードは core のメッセージをそのまま使う */
export function problemMessage(code: string, coreMessage: string): string {
  return Object.prototype.hasOwnProperty.call(PROBLEM_MESSAGES, code)
    ? PROBLEM_MESSAGES[code]
    : coreMessage;
}
