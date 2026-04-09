# Phase 3: 回路管理ロジックの統合 ✅ 完了

## 概要

Phase 1・2 で構築した状態管理と UI コンポーネントを統合し、実際に動作する Sub-Circuit エディタを完成させる。

## ステータス: ✅ 完了

すべての Phase 3 要件が実装済みであることを確認しました。

## 要件

### 1. Main 回路の保護

- サイドバーの CircuitListSidebar で Main 回路に削除ボタン（×）を表示しない
- Main 回路は絶対に削除不可
- **ステータス**: ✅ 既に CircuitListSidebar.tsx に実装済み

### 2. タブの開閉とサイドバーからの再オープン

- すべてのタブを閉じることが可能（タブ 0 個許容）
- タブを閉じても回路データは削除されない（プロジェクトに残る）
- サイドバーから回路をクリックして新しいタブを開く
- **ステータス**: ✅ 既に CircuitContainer と panelAtom に実装済み

### 3. サブ回路の識別子バリデーション

バリデーションで以下をチェック:
- 空文字列: 「識別子を入力してください」
- 重複する識別子: 「同名のサブ回路が既に存在します」
- 循環参照チェック（将来の拡張）

**ステータス**: ✅ 既に projectAtom.validateSubCircuitName に実装済み
- CreateSubCircuitDialog で validateName 関数を使用してリアルタイムバリデーション

### 4. シミュレーション統合

Main 回路のシミュレーション時に、配置されたサブ回路モジュールも統合する。

#### 現状の問題

useSimulation.ts の current 実装:
- 各パネルのサーキットは独立してシミュレーション
- Main 回路作成時に modules フィールドが WasmSimulatorFactory.create に渡されていない

#### 変更内容

useSimulation.ts の start() 内で:

```typescript
// Main 回路の場合
if (ref.main) {
  circuitInput = {
    wires: project.wires,
    modules: project.modules,      // ← モジュール追加
    generators: project.generators
  };
}
```

#### 注意

- サブ回路の modules フィールド内にネストされたモジュール（別サブ回路の参照）が存在する場合、それについては WASM シミュレーター側で処理
- サブ回路自身は modules がない単純な親回路として扱う（sub_input/sub_output は表示用、シミュレーション時は無視）

### 5. テストの作成

新規・修正テスト:
- useSimulation.spec.tsx: modules 統合のテスト
- projectAtom.spec.ts: validateSubCircuitName のテスト（既存のものを活用）
- CircuitContainer.spec.tsx: sidebar + dialog 統合テスト（簡便版）

## 実装手順

1. useSimulation.ts を修正（modules フィールドを含める）
2. useSimulation.spec.tsx を修正（modules テスト追加）
3. テスト実行
4. ドキュメント更新
5. コミット

## ファイル修正一覧

| ファイル | 変更 | 詳細 |
|---|---|---|
| src/web/hooks/useSimulation.ts | 修正 | Main 回路作成時に modules を含める |
| src/tests/web/useSimulation.spec.tsx | 修正 | modules 統合のテストケース追加 |
| docs-ai/tasks/sub-circuit-ui/index.md | 修正 | Phase 3 完了表記 |
