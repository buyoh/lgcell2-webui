# circuitAtom / GridSubPorts のデッドコード整理

`circuitAtom`（派生 atom）のサブポート注入ロジックが本番未使用、`GridSubPorts` コンポーネントもどこからも import されていない。

作成日: 2026-04-23
ステータス: 未着手
重要度: medium
元タスク: code-review-4 #5, #6

## 背景・動機

`sub-circuit-ports` タスクで以下が実装された:
- `circuitAtom` 内にサブ回路編集時の `subPorts` 注入ロジック（ポートセルを cells/bounds にマージ）
- `GridSubPorts` コンポーネント（サブ回路のポート端子マーカーを描画）

しかし、描画は `PaneContainer` が `parseCircuit(paneCircuitInput)` を直接呼ぶ方式に変更されたため、`circuitAtom` を経由しなくなった。結果として:
- `circuitAtom` のサブポート注入ロジック（L83-L109）は実行されない
- `GridSubPorts` は `GridView` から呼ばれておらず、サブ回路編集画面でポートが視覚的に区別されない

## 問題点

1. `circuitAtom`（パース済み Circuit 派生 atom）が `src/web/` 本番コードから参照されていない
   - テスト `circuitAtom.spec.ts` からは参照されるが、本番描画では経由しない
   - 「`parseCircuit` の直接呼び出し vs `circuitAtom`」のどちらが正規経路か不明瞭
2. `GridSubPorts` を import しているファイルが無い

## 設計・方針

### 案A: circuitAtom を活用して GridSubPorts を配線する

- `PaneContainer` で `circuitAtom` 派生（またはペインスコープ版）を使うよう統一
- `GridView` で `circuit.subPorts` が存在するとき `<GridSubPorts>` を描画

### 案B: デッドコードを削除する

- `circuitAtom` のサブポート注入ロジックを削除、`circuitAtom.spec.ts` の該当 describe も除去
- `GridSubPorts.tsx` を削除
- サブポート表示が将来必要になった場合は再実装

### 判断基準

サブ回路ポート表示機能を現時点で有効にするなら案A、整理を優先するなら案B。

## 影響範囲

- **案A**: `src/web/containers/PaneContainer.tsx`, `src/web/components/GridView.tsx`, `src/web/stores/circuitAtom.ts`
- **案B**: `src/web/stores/circuitAtom.ts`, `src/web/components/GridSubPorts.tsx`, `src/tests/web/circuitAtom.spec.ts`
