# グリッドマウス操作の統合 — useGridInteraction

## ステータス

**未着手**

- [ ] Phase 1: InteractionState 型と状態遷移ロジックの実装
- [ ] Phase 2: useGridInteraction フックの実装
- [ ] Phase 3: GridView・PaneContainer・CircuitContainer の統合
- [ ] Phase 4: 既存フックの削除とテストの移行
- [ ] Phase 5: バグ修正の検証テスト

## 問題点

### 1. ドラッグ終了時にセル選択が誤発火する（バグ）

**再現手順:**

1. Positive モードに切り替える
2. 始点セルをクリック → `selectedCells = [pos]`
3. Shift+左ドラッグで viewport をスクロール
4. マウスを離す（mouseup）

**期待:** スクロール終了のみ。セル選択は発生しない。

**実際:** mouseup 後にブラウザが `click` イベントを発火し、カーソル下のセルが終点として選択され、意図しない Wire が作成される。

**原因:** `useGridDrag` は `didDrag` フラグを返すが、`GridView` のセル `onClick` ハンドラはこのフラグを参照しておらず、ドラッグ後のクリックを抑制できない。各フックが独立して動作し、操作状態を共有する仕組みがない。

### 2. マウス操作フックが分散している

現在 4 つのフックがそれぞれ独立に存在する:

| フック | 配置先 | 操作 | イベント |
|---|---|---|---|
| `useCellSelection` | CircuitContainer | セル選択・Wire 操作 | SVG rect `onClick` |
| `useGridDrag` | GridView | Shift+ドラッグでパン | div `onMouseDown` + global `mousemove/mouseup` |
| `useGridZoom` | GridView | ホイールでズーム | div `wheel` |
| `useRectangleSelection` | PaneContainer | 矩形ドラッグ選択 | SVG `onMouseDown/Move/Up` |

フック間の状態共有がなく、1 つの操作（ドラッグ）が別の操作（セル選択）に干渉する設計ミスが生じている。

## 変更方針

### 状態遷移マシンによる排他制御

新しい `useGridInteraction` フックを導入し、すべてのマウス操作を一元管理する。操作の排他制御を状態遷移マシンで行い、複数のイベントが同時に発火する状況を防ぐ。

`useGridZoom` はホイールイベントのみで他の操作と競合しないため、統合対象外とする。

#### 状態遷移図

```
                         ┌──────────────────────────────────────────┐
                         │                                          │
                         ▼                                          │
                    ┌─────────┐                                     │
         ┌─────────┤  idle    ├──────────┐                          │
         │         └────┬─────┘          │                          │
         │              │                │                          │
    shift+mousedown   click on cell   mousedown                    │
    (any mode)        (edit mode)     (view mode, no shift)         │
         │              │                │                          │
         ▼              ▼                ▼                          │
    ┌──────────┐  ┌────────────┐  ┌───────────────────┐            │
    │ dragging │  │cell-selected│  │rectangle-selecting│            │
    └────┬─────┘  └──┬───┬─────┘  └─────────┬─────────┘            │
         │           │   │                   │                      │
      mouseup     click  shift+mousedown  mouseup                  │
         │        on cell    │               │                      │
         │           │       │               │                      │
         │           ▼       ▼               │                      │
         │      wire op   ┌──────────┐       │                      │
         │      → idle    │ dragging │       │                      │
         │                └────┬─────┘       │                      │
         │                  mouseup          │                      │
         │                     │             │                      │
         └─────────────────────┴─────────────┴──────────────────────┘
                           → idle (操作完了)
```

#### 状態の定義

```typescript
type InteractionState =
  | { kind: 'idle' }
  | { kind: 'cell-selected'; cell: Pos }
  | { kind: 'dragging'; startX: number; startY: number; offsetX: number; offsetY: number }
  | { kind: 'rectangle-selecting'; rect: SelectionRect };
```

#### 排他制御のルール

1. **dragging 中**: すべてのクリックイベントを無視する。mouseup で `idle` に戻る。
2. **cell-selected 中 + shift+mousedown**: `dragging` に遷移する。mouseup 後はセル選択状態を破棄して `idle` に戻る（ワイヤ追加しない）。
3. **rectangle-selecting 中**: クリックイベントを無視する。mouseup で選択確定して `idle` に戻る。
4. **idle 以外のとき**: 新しい操作を開始しない。

## 詳細設計

詳細は以下のサブドキュメントを参照:

- [Phase 1: InteractionState と遷移ロジック](./phase1-state-machine.md)
- [Phase 2: useGridInteraction フック](./phase2-hook.md)
- [Phase 3: コンポーネント統合](./phase3-integration.md)
- [Phase 4: 既存フック削除とテスト移行](./phase4-cleanup.md)

## 影響範囲

### 変更対象ファイル

| ファイル | 変更内容 |
|---|---|
| `src/web/hooks/useGridInteraction.ts` | **新規作成** — 統合フック |
| `src/web/hooks/gridInteractionReducer.ts` | **新規作成** — 状態遷移ロジック |
| `src/web/components/GridView.tsx` | イベントハンドラを `useGridInteraction` の返り値に置換 |
| `src/web/containers/PaneContainer.tsx` | `useRectangleSelection` の呼び出しを削除、`useGridInteraction` の props 渡し |
| `src/web/containers/CircuitContainer.tsx` | `useCellSelection` の呼び出しを削除、`useGridInteraction` に統合 |
| `src/web/hooks/useCellSelection.ts` | **削除**（ロジックは `useGridInteraction` に統合） |
| `src/web/hooks/useGridDrag.ts` | **削除**（ロジックは `useGridInteraction` に統合） |
| `src/web/hooks/useRectangleSelection.ts` | **削除**（ロジックは `useGridInteraction` に統合） |
| `src/tests/web/useCellSelection.spec.ts` | テストを `useGridInteraction.spec.ts` に移行 |
| `src/tests/web/useGridDrag.spec.tsx` | テストを `useGridInteraction.spec.ts` に移行 |

### 変更しないファイル

| ファイル | 理由 |
|---|---|
| `src/web/hooks/useGridZoom.ts` | ホイールイベントのみで競合しない |
| `src/tests/web/useGridZoom.spec.tsx` | 変更不要 |
| `src/web/stores/` | Atom の構造は変更しない |
