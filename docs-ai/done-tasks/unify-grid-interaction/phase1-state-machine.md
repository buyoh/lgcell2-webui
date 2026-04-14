# Phase 1: InteractionState と遷移ロジック

## 概要

マウス操作の排他制御を行う状態遷移ロジックを純粋関数として実装する。React の `useReducer` で利用可能な reducer パターンを採用する。

## ファイル

`src/web/hooks/gridInteractionReducer.ts`

## 状態型

```typescript
import type { Pos, SelectionRect } from '../types/circuit';

/** グリッド操作の状態 */
export type InteractionState =
  | { kind: 'idle' }
  | { kind: 'cell-selected'; cell: Pos }
  | { kind: 'dragging'; startX: number; startY: number; offsetX: number; offsetY: number }
  | { kind: 'rectangle-selecting'; rect: SelectionRect };
```

## アクション型

```typescript
export type InteractionAction =
  /** セルがクリックされた（edit モード） */
  | { type: 'CELL_CLICK'; pos: Pos; cellExists: boolean }
  /** Shift+マウスダウン（パン開始） */
  | { type: 'SHIFT_MOUSE_DOWN'; startX: number; startY: number; offsetX: number; offsetY: number }
  /** マウスダウン（view モードの矩形選択開始） */
  | { type: 'RECT_SELECT_START'; svgPoint: { x: number; y: number } }
  /** マウス移動（ドラッグ中 or 矩形選択中） */
  | { type: 'MOUSE_MOVE'; clientX: number; clientY: number }
  /** マウスアップ（操作終了） */
  | { type: 'MOUSE_UP' }
  /** 選択クリア（モード切替時など） */
  | { type: 'CLEAR' };
```

## Reducer 関数

```typescript
export function interactionReducer(
  state: InteractionState,
  action: InteractionAction,
): InteractionState {
  switch (action.type) {
    case 'CELL_CLICK':
      // dragging / rectangle-selecting 中はクリックを無視
      if (state.kind === 'dragging' || state.kind === 'rectangle-selecting') {
        return state;
      }
      if (!action.cellExists) {
        return { kind: 'idle' };
      }
      if (state.kind === 'idle') {
        return { kind: 'cell-selected', cell: action.pos };
      }
      if (state.kind === 'cell-selected') {
        // 同じセル → 選択解除
        if (state.cell.x === action.pos.x && state.cell.y === action.pos.y) {
          return { kind: 'idle' };
        }
        // 2つ目のセル → idle に戻す（副作用は呼び出し元で処理）
        return { kind: 'idle' };
      }
      return state;

    case 'SHIFT_MOUSE_DOWN':
      // dragging / rectangle-selecting 中は無視
      if (state.kind === 'dragging' || state.kind === 'rectangle-selecting') {
        return state;
      }
      return {
        kind: 'dragging',
        startX: action.startX,
        startY: action.startY,
        offsetX: action.offsetX,
        offsetY: action.offsetY,
      };

    case 'RECT_SELECT_START':
      if (state.kind !== 'idle') return state;
      return {
        kind: 'rectangle-selecting',
        rect: {
          startX: action.svgPoint.x,
          startY: action.svgPoint.y,
          currentX: action.svgPoint.x,
          currentY: action.svgPoint.y,
        },
      };

    case 'MOUSE_UP':
      if (state.kind === 'dragging') {
        return { kind: 'idle' };
      }
      if (state.kind === 'rectangle-selecting') {
        return { kind: 'idle' };
      }
      return state;

    case 'CLEAR':
      return { kind: 'idle' };

    default:
      return state;
  }
}
```

### 設計上の注意

- **副作用を含まない**: reducer は純粋関数。Wire 操作・viewport offset 更新・矩形選択の確定は呼び出し元（`useGridInteraction`）で行う。
- **cell-selected → dragging 遷移**: 始点選択中に Shift+ドラッグした場合、セル選択は破棄される。これにより「始点選択 → スクロール → mouseup でワイヤ作成」のバグを防ぐ。
- **MOUSE_MOVE は reducer に含めない**: ドラッグ中の viewport offset 更新と矩形座標の更新は高頻度で発生するため、reducer を経由せず ref で直接処理する。

## テスト方針

`src/tests/web/gridInteractionReducer.spec.ts` を作成し、すべての状態遷移をテストする。

主なテストケース:

1. **idle → cell-selected**: セルクリックで始点選択
2. **cell-selected → idle (Wire操作)**: 2つ目のセルクリックで idle に戻る
3. **cell-selected → idle (同セル)**: 同じセルクリックで選択解除
4. **cell-selected → dragging**: Shift+mousedown でドラッグ開始（始点破棄）
5. **idle → dragging**: Shift+mousedown でドラッグ開始
6. **dragging → idle**: mouseup でドラッグ終了
7. **dragging + CELL_CLICK**: 無視される
8. **idle → rectangle-selecting**: mousedown（view）で矩形選択開始
9. **rectangle-selecting → idle**: mouseup で矩形選択確定
10. **rectangle-selecting + CELL_CLICK**: 無視される
11. **CLEAR**: 任意の状態から idle に戻る
