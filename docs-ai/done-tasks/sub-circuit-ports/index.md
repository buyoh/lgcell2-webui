# サブ回路ポート定義・配置・シミュレーション制限

サブ回路の入出力ポート（端子）を定義・配置するUIと、サブ回路に対するシミュレーション制限を実装する。

作成日: 2026-04-15
ステータス: 完了

## 背景・動機

サブ回路 UI（タブ・サイドバー・作成ダイアログ）とサブ回路配置モード（`place-sub`）の実装は完了しているが、以下の機能が未実装のまま残っている。

### 現状の問題

1. **サブ回路作成時にポート数を指定できない**: `CreateSubCircuitDialog` は識別子のみを受け付け、`sub_input: []`, `sub_output: []` で初期化される。ポートが空のサブ回路は `place-sub` 配置時に「サブ回路にポートが定義されていません」エラーになる
2. **サブ回路グリッド上に端子位置が表示されない**: サブ回路を編集しても `sub_input` / `sub_output` の位置が視覚的に区別されない。ユーザーはどこに入力・出力端子があるか把握できない
3. **サブ回路内で端子を配置するUIが存在しない**: 端子位置の変更手段がない
4. **サブ回路にシミュレーションが実行できてしまう**: サブ回路は設計のみの定義であり実体を伴わないため、シミュレーションは不可能だが、現在は制限されていない

### 仕様参照

- `local/spec/sub-circuit.md` — ポート列制約（Column Port Constraint）
  - 同一 x 座標: ポート列内のすべてのポートは同じ x を持つ
  - 連続 y 座標: ポート列内の y は隙間なく連続する
  - 出力列 > 入力列: 出力ポートの x は入力ポートの x より大きい

## 設計・方針

4 つの機能に分割して実装する。

| フェーズ | ドキュメント | 内容 |
|---|---|---|
| Phase 1 | [creation-dialog.md](creation-dialog.md) | サブ回路作成時に入出力ポート数を指定 |
| Phase 2 | [port-placement.md](port-placement.md) | サブ回路グリッド上での端子表示と配置UI |
| Phase 3 | [simulation-restriction.md](simulation-restriction.md) | サブ回路に対するシミュレーション制限 |
| Phase 4 | [module-placement-fix.md](module-placement-fix.md) | サブ回路モジュール配置の修正・統合 |

## ステップ

- [x] Phase 1: CreateSubCircuitDialog にポート数入力を追加
  - [x] `addSubCircuit` をポート数引数に対応
  - [x] ダイアログ UI の変更
  - [x] バリデーション
  - [x] テスト
- [x] Phase 2: サブ回路グリッドにおけるポート端子の表示・配置
  - [x] `Circuit` 型に `subPorts` 情報を追加
  - [x] `circuitAtom` でサブ回路端子を抽出・注入
  - [x] GridView に端子マーカーを描画（`GridSubPorts` コンポーネント）
  - [x] EditorMode に `place-input-port` / `place-output-port` を追加
  - [x] Toolbar にポート配置ボタンを追加（サブ回路編集時のみ）
  - [x] 端子配置ロジックの実装（`relocateSubInput` / `relocateSubOutput`）
  - [x] `useGridInteraction` でポート配置クリックハンドラを追加
  - [x] テスト
- [x] Phase 3: サブ回路のシミュレーション制限
  - [x] `useSimulation` でサブ回路パネルをスキップ
  - [x] ExecutionPanel にサブ回路非対応表示
  - [x] テスト
- [x] Phase 4: サブ回路モジュール配置の修正・統合
  - [x] `computeModulePorts` に占有領域（`occupiedCells`）を追加
  - [x] `validateModulePlacement` を占有領域全体で重複チェック（ワイヤ端点含む）
  - [x] 自己参照・循環参照チェック（`hasCircularDependency`）
  - [x] テスト
  - [ ] 循環依存チェック（`hasCircularDependency`）
  - [ ] 配置対象セレクタから自回路・循環参照先を除外
  - [ ] テスト

## 変更対象ファイル概要

### 変更

| ファイル | 変更内容 |
|---|---|
| `src/web/components/CreateSubCircuitDialog.tsx` | ポート数入力フィールド追加 |
| `src/web/stores/projectAtom.ts` | `addSubCircuit` のシグネチャ変更 |
| `src/web/types/circuit.ts` | `EditorMode` 拡張、`SubPorts` 型追加 |
| `src/web/services/circuitParser.ts` | サブ回路端子情報の抽出 |
| `src/web/components/GridView.tsx` | 端子マーカー描画 |
| `src/web/components/Toolbar.tsx` | ポート配置モードボタン追加 |
| `src/web/stores/circuitAtom.ts` | 書き込みで `sub_input` / `sub_output` 更新 |
| `src/web/hooks/useCellSelection.ts` | ポート配置モードのクリック処理 |
| `src/web/hooks/useSimulation.ts` | サブ回路パネルのスキップ |
| `src/web/containers/CircuitContainer.tsx` | ポート配置ハンドラの統合、自己参照・循環依存チェック |
| `src/web/components/ExecutionPanel.tsx` | サブ回路非対応表示 |
| `src/web/services/circuitOperations.ts` | `computeModulePorts` に占有領域追加、バリデーション強化 |
