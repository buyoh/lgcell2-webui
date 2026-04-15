# コードレビュー: モジュール責務の整合性

stores/ を中心にモジュールと責務の対応関係をレビューし、単一責任原則に反する配置を洗い出す。

作成日: 2026-04-15
ステータス: 設計完了（未実装）

## 背景・動機

`copilot-instructions.md` の「単一責任原則に従い、モジュール・構造体を分割する」ルールに基づき、stores/・types/・services/ の各モジュールが責務に沿った配置になっているかレビューする。

---

## 問題一覧

### 1. `cellSizeAtom` が `circuitAtom.ts` に存在する

- **重要度**: high
- **違反ルール**: 単一責任原則 — `circuitAtom.ts` は回路データの管理を責務とするが、`cellSizeAtom` は描画ズームレベル（ビューポート表示）に関する状態であり、回路ロジックとは無関係
- **現状**:
  - `cellSizeAtom` は `panelAtom.cellSize` への委譲であり、`viewportOffsetAtom`（`viewportAtom.ts`）と同じ仕組み
  - `viewportAtom.ts` が `cellSizeAtom` を `circuitAtom.ts` から import しており、ビューポート同士の依存が別モジュールを経由する不自然な構造になっている
- **影響ファイル**:
  - `src/web/stores/circuitAtom.ts` — `cellSizeAtom` の定義を削除
  - `src/web/stores/viewportAtom.ts` — `cellSizeAtom` の定義を追加、import を自モジュール内に変更
  - `src/web/hooks/useGridZoom.ts` — import パスを `circuitAtom` → `viewportAtom` に変更
  - `src/web/containers/CircuitContainer.tsx` — import パスを変更
  - `src/tests/web/circuitAtom.spec.ts` — `cellSizeAtom` 関連テストを移動
  - `src/tests/web/viewportAtom.spec.ts` — `cellSizeAtom` テストを追加
  - `src/tests/web/useGridZoom.spec.tsx` — import パスを変更
- **解決策**: `cellSizeAtom` の定義を `viewportAtom.ts` へ移動する。`viewportAtom.ts` は既にビューポート関連の状態（`viewportOffsetAtom`, `syncViewportWithBoundsAtom`）を管理しているため、`cellSizeAtom` もここに属するのが自然

### 2. `ViewportOffset` インターフェースの重複・未使用

- **重要度**: low
- **違反ルール**: 型の一元管理 — `viewportAtom.ts` に定義された `ViewportOffset` は `{ x: number; y: number }` で、`types/circuit.ts` の `Pos` と同一構造。エクスポートされているがどこからも import されていない（デッドコード）
- **現状**:
  - `viewportAtom.ts` の write 関数の引数型としてのみ使用
  - `PanelState.viewportOffset` の型は `Pos`
  - `PaneAtomsContext.ts` の `viewportOffsetAtom` 型も `Pos` を使用
- **影響ファイル**:
  - `src/web/stores/viewportAtom.ts` — `ViewportOffset` を削除し、`Pos` に統一
- **解決策**: `ViewportOffset` インターフェースを削除し、`Pos` 型に統一する。`viewportAtom.ts` 内の `ViewportOffset` 参照を `Pos` に置き換える

### 3. `ClipboardData` 型が `circuitOperations.ts`（service）に定義されている

- **重要度**: medium
- **違反ルール**: 依存方向の一貫性 — `selectionAtom.ts`（store）が `circuitOperations.ts`（service）から型を import している。store → service の依存は一般的なレイヤー設計（types → stores → services）に反する
- **現状**:
  - `ClipboardData` は `circuitOperations.ts` で定義
  - `selectionAtom.ts` が `import type { ClipboardData } from '../services/circuitOperations'` で使用
  - `CircuitContainer.tsx` は `circuitOperations.ts` の関数と型を直接 import（これは containers → services なので問題なし）
- **影響ファイル**:
  - `src/web/types/circuit.ts` — `ClipboardData` 型を追加
  - `src/web/services/circuitOperations.ts` — 型定義をここから削除し、`types/circuit.ts` から import
  - `src/web/stores/selectionAtom.ts` — import 元を `types/circuit.ts` に変更
  - `src/web/containers/CircuitContainer.tsx` — `ClipboardData` の import を使用していれば変更
- **解決策**: `ClipboardData` 型を `types/circuit.ts` へ移動する。store も service も types に依存する形にし、依存方向を統一する
