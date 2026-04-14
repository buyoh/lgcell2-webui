# Phase 4: 既存フック削除とテスト移行

## 概要

統合完了後、不要になった既存フックを削除し、テストを `useGridInteraction` 用に移行する。

## 削除対象ファイル

| ファイル | 理由 |
|---|---|
| `src/web/hooks/useCellSelection.ts` | ロジックは `useGridInteraction` 内に統合済み |
| `src/web/hooks/useGridDrag.ts` | ロジックは `useGridInteraction` 内に統合済み |
| `src/web/hooks/useRectangleSelection.ts` | ロジックは `useGridInteraction` 内に統合済み |

## テスト移行

### 新規テストファイル

| ファイル | テスト対象 |
|---|---|
| `src/tests/web/gridInteractionReducer.spec.ts` | reducer の状態遷移（純粋関数テスト） |
| `src/tests/web/useGridInteraction.spec.ts` | 統合フックの動作（renderHook テスト） |

### 削除対象テストファイル

| ファイル | 理由 |
|---|---|
| `src/tests/web/useCellSelection.spec.ts` | テストケースは `useGridInteraction.spec.ts` に移行 |
| `src/tests/web/useGridDrag.spec.tsx` | テストケースは `useGridInteraction.spec.ts` に移行 |

### テストケースの移行マッピング

#### useCellSelection.spec.ts → useGridInteraction.spec.ts

| 既存テストケース | 移行先テストケース |
|---|---|
| view モードでクリックしても何も起きない | edit モード以外では handleCellClick が無視される |
| 1つ目のセルが選択される | idle → cell-selected 遷移 |
| cellExists=false で選択クリア | cellExists=false で idle に戻る |
| 同じセル再クリックで選択解除 | cell-selected + 同セル → idle |
| 2つ目のセル選択で Wire 追加 | cell-selected + 他セル → Wire 操作 → idle |
| 既存 Wire 重複は追加されない | 重複 Wire テスト（ロジック側は変更なし） |
| clearSelection | clearSelection → idle |

#### useGridDrag.spec.tsx → useGridInteraction.spec.ts

| 既存テストケース | 移行先テストケース |
|---|---|
| 初期状態で isDragging = false | 初期状態で interactionState.kind = idle |
| shift+左クリックでドラッグ開始 | SHIFT_MOUSE_DOWN → dragging 遷移 |
| mouseup でドラッグ終了 | dragging + MOUSE_UP → idle |
| 5px 閾値テスト | 閾値未達時に offset 変更なし |

### 新規追加テストケース（バグ修正の検証）

`useGridInteraction.spec.ts` に以下を追加:

1. **ドラッグ中にセルクリックが無視される**: `dragging` 状態で `handleCellClick` を呼んでも `selectedCells` が変わらず、Wire 操作が発生しないこと
2. **始点選択中にドラッグ開始でセル選択が破棄される**: `cell-selected` 状態で `SHIFT_MOUSE_DOWN` を dispatch すると `dragging` に遷移し、mouseup 後に `idle`（始点セルの情報は消失）
3. **ドラッグ直後のクリックが抑制される**: mouseup 直後の `handleCellClick` が `dragEndedRef` により no-op になること

## 削除手順

プロジェクトルールに従い、ファイル削除は `.trash/` ディレクトリへの移動で行う。

```bash
mkdir -p .trash/hooks
mv src/web/hooks/useCellSelection.ts .trash/hooks/
mv src/web/hooks/useGridDrag.ts .trash/hooks/
mv src/web/hooks/useRectangleSelection.ts .trash/hooks/
mkdir -p .trash/tests
mv src/tests/web/useCellSelection.spec.ts .trash/tests/
mv src/tests/web/useGridDrag.spec.tsx .trash/tests/
```
