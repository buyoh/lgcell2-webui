# CircuitContainer の TypeScript コンパイルエラー 3 件

`CircuitContainer.tsx` に TypeScript コンパイルエラーが 3 件残っており、サブ回路関連機能が実際には動作しない状態。

作成日: 2026-04-23
ステータス: 完了
重要度: high
元タスク: code-review-4 #1

## 背景・動機

`sub-circuit-ports` タスクで `addSubCircuit` のシグネチャ拡張、`Toolbar` / `ExecutionPanel` への `isSubCircuit` prop 追加が行われたが、それらを呼び出す `CircuitContainer` 側が未追従のまま残っている。

## 問題点

1. `addSubCircuit(project, name)` — 4 引数のうち 2 つが不足
   - `handleAddSubCircuit` の型が `(name: string) => void` で、`CreateSubCircuitDialog.onSubmit: (name, inputCount, outputCount) => void` と不整合
2. `<Toolbar>` に必須 prop `isSubCircuit` が渡されていない
3. `<ExecutionPanel>` に必須 prop `isSubCircuit` が渡されていない

## 設計・方針

### 案A（推奨）: CircuitContainer を新 API に合わせる

- `handleAddSubCircuit` を `(name: string, inputCount: number, outputCount: number) => void` に変更し、`addSubCircuit(project, name, inputCount, outputCount)` を呼ぶ
- `activeCircuitRefAtom` から `isSubCircuit = activeCircuitRef !== null && !activeCircuitRef.main` を導出し、`Toolbar` と `ExecutionPanel` に渡す

### 案B（非推奨）: 子コンポーネント側の署名を緩める

- `isSubCircuit` を optional にすると、サブ回路編集中の機能分岐が曖昧になる

## 影響範囲

- `src/web/containers/CircuitContainer.tsx`
- 既存テスト `CreateSubCircuitDialog.spec.tsx` は `(name, 1, 1)` 形式で `onSubmit` を呼んでおり無影響

## 進捗

- 2026-04-23 案A で実装。
  - `handleAddSubCircuit` を `(name, inputCount, outputCount)` 3 引数へ拡張し、`addSubCircuit(project, name, inputCount, outputCount)` を呼び出すよう修正。
  - `activeCircuitRefAtom` から `isSubCircuit = activeCircuitRef !== null && !activeCircuitRef.main` を導出し、`<Toolbar>` / `<ExecutionPanel>` に渡すよう修正。
  - 追加テスト `src/tests/web/CircuitContainer.spec.tsx` にて、
    - Main アクティブ時は Input Port / Output Port ボタンが非表示、
    - サブ回路アクティブ時は表示、
    - ダイアログ送信で指定した入出力数でサブ回路が生成されること、を確認。
  - `npm test` 全 239 件 PASS、`npm run lint-fix` 正常終了、`get_errors` 上の TypeScript エラー 0 件。
