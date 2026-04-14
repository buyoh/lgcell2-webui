# Phase 2: useGridInteraction フック

## 概要

`gridInteractionReducer` を内部で使用し、セル選択・ドラッグパン・矩形選択の 3 つの操作を統合的に管理するカスタムフック。

## ファイル

`src/web/hooks/useGridInteraction.ts`

## インターフェース

```typescript
export interface UseGridInteractionParams {
  mode: EditorMode;
  circuitInput: WasmCircuitInput;
  setCircuitInput: (input: WasmCircuitInput) => void;
  circuit: Circuit;
  svgRef: React.RefObject<SVGSVGElement | null>;
  cellSize: number;
  offset: Pos;
  setOffset: (offset: Pos) => void;
  onPlaceModule?: (pos: Pos) => void;
}

export interface UseGridInteractionResult {
  /** 現在の操作状態 */
  interactionState: InteractionState;
  /** ドラッグ中かどうか（CSS クラス用） */
  isDragging: boolean;
  /** 選択中のセル一覧（edit モード: 始点、view モード: 矩形選択結果） */
  selectedCells: Pos[];
  /** 矩形選択中の矩形（SVG 座標系） */
  selectionRect: SelectionRect | null;
  /** セルクリック時のハンドラ */
  handleCellClick: (pos: Pos, cellExists: boolean) => void;
  /** 選択クリア */
  clearSelection: () => void;
  /** div 要素に設定するイベントハンドラ */
  containerHandlers: {
    onMouseDown: (event: React.MouseEvent<HTMLElement>) => void;
  };
  /** SVG 要素に設定するイベントハンドラ */
  svgHandlers: {
    onMouseDown: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseMove: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseUp: (event: React.MouseEvent<SVGSVGElement>) => void;
  };
}
```

## 内部構成

### useReducer + 副作用パターン

```typescript
export function useGridInteraction(params: UseGridInteractionParams): UseGridInteractionResult {
  const [state, dispatch] = useReducer(interactionReducer, { kind: 'idle' });
  const [viewSelectedCells, setViewSelectedCells] = useAtom(viewSelectedCellsAtom);
  const [selectionRect, setSelectionRect] = useAtom(selectionRectAtom);

  // ドラッグ用の ref（高頻度更新を避ける）
  const dragStateRef = useRef<...>(null);
  const pendingDragRef = useRef<...>(null);

  // ...
}
```

### イベントハンドラの実装方針

#### containerHandlers.onMouseDown（div 要素用）

Shift+左クリックで drag 開始を通知。

```typescript
const onContainerMouseDown = useCallback((event: React.MouseEvent<HTMLElement>) => {
  if (event.button !== 0 || !event.shiftKey) return;
  event.preventDefault();
  dispatch({
    type: 'SHIFT_MOUSE_DOWN',
    startX: event.clientX,
    startY: event.clientY,
    offsetX: offset.x,
    offsetY: offset.y,
  });
  // global mousemove/mouseup リスナーを登録（useEffect 経由）
}, [offset]);
```

#### handleCellClick（セル要素用）

state.kind をチェックし、dragging/rectangle-selecting 中はスキップ。

```typescript
const handleCellClick = useCallback((pos: Pos, cellExists: boolean) => {
  if (mode === 'view') return;
  if (mode === 'place-sub') {
    onPlaceModule?.(pos);
    return;
  }

  // state.kind が 'dragging' なら無視（reducer 側でも排他されるが二重チェック）
  if (state.kind === 'dragging') return;

  if (state.kind === 'cell-selected' && cellExists) {
    const src = state.cell;
    const dst = pos;
    // 同じセル → 選択解除
    if (src.x === dst.x && src.y === dst.y) {
      dispatch({ type: 'CELL_CLICK', pos, cellExists });
      return;
    }
    // Wire 操作を実行（副作用）
    if (mode === 'positive' || mode === 'negative') {
      const updated = addWire(circuitInput, src, dst, mode);
      if (updated !== null) setCircuitInput(updated);
    } else if (mode === 'delete') {
      const updated = removeWire(circuitInput, src, dst);
      if (updated !== null) setCircuitInput(updated);
    }
  }

  dispatch({ type: 'CELL_CLICK', pos, cellExists });
}, [state, mode, circuitInput, setCircuitInput, onPlaceModule]);
```

#### svgHandlers（SVG 要素用）

矩形選択の開始・更新・確定を処理。

- `onMouseDown`: view モードかつ非 shift で `RECT_SELECT_START` を dispatch
- `onMouseMove`: `rectangle-selecting` 中に `selectionRectAtom` を直接更新（高頻度のため reducer 経由しない）
- `onMouseUp`: `rectangle-selecting` 中にセルの当たり判定を行い `viewSelectedCellsAtom` を更新、`MOUSE_UP` を dispatch

#### global mousemove/mouseup（ドラッグ用）

`useEffect` で `state.kind === 'dragging'` 時にのみ登録。

```typescript
useEffect(() => {
  if (state.kind !== 'dragging') return;

  const handleMouseMove = (event: MouseEvent) => {
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    setOffset({
      x: state.offsetX - dx,
      y: state.offsetY - dy,
    });
  };

  const handleMouseUp = () => {
    dispatch({ type: 'MOUSE_UP' });
  };

  window.addEventListener('mousemove', handleMouseMove);
  window.addEventListener('mouseup', handleMouseUp);
  return () => {
    window.removeEventListener('mousemove', handleMouseMove);
    window.removeEventListener('mouseup', handleMouseUp);
  };
}, [state, setOffset]);
```

### ドラッグ後のクリック抑制

ブラウザは mousedown → mousemove → mouseup 後に `click` イベントを発火する場合がある。これを防ぐために以下の 2 段階の抑制を行う:

1. **reducer レベル**: `dragging` 中の `CELL_CLICK` は無視する
2. **handleCellClick レベル**: mouseup → `idle` → click の間のタイミングで発火する click を抑制するため、`dragEndedRef` フラグを使用する

```typescript
const dragEndedRef = useRef(false);

// mouseup 時（MOUSE_UP dispatch 時）
const handleMouseUp = () => {
  dragEndedRef.current = true;
  dispatch({ type: 'MOUSE_UP' });
};

// handleCellClick 内
if (dragEndedRef.current) {
  dragEndedRef.current = false;
  return; // ドラッグ直後のクリックを無視
}
```

この ref ベースのアプローチにより、useReducer の状態遷移（非同期）と click イベントのタイミングのずれを吸収する。

### ドラッグ閾値

現行の `useGridDrag` と同様に 5px の閾値を設ける。閾値未満の場合はドラッグ開始とみなさない（`pendingDragRef` の仕組み）。

ただし `InteractionState` は `SHIFT_MOUSE_DOWN` で即座に `dragging` に遷移させる。閾値の判定はフック内部で行い、閾値未満でのマウスアップは即座に `MOUSE_UP` → `idle` に戻す。reducer をシンプルに保ち、閾値判定はフック内の ref で行う。

## テスト方針

`src/tests/web/useGridInteraction.spec.ts` を作成。

テストは `renderHook` ベースで、以下を確認:

- edit モードでのセル選択 → Wire 操作 → 選択クリアのフロー
- ドラッグ中はセルクリックが無視されること
- ドラッグ直後のクリックが `dragEndedRef` により抑制されること
- view モードでの矩形選択のフロー
- `clearSelection` によるリセット
- モード切替時の状態クリア
