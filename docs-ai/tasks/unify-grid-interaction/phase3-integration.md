# Phase 3: コンポーネント統合

## 概要

`useGridInteraction` の返り値を `GridView`・`PaneContainer`・`CircuitContainer` に接続し、既存のフック呼び出しを置き換える。

## 変更方針

### フックの呼び出し元の移動

現状:

```
CircuitContainer
  └─ useCellSelection()        ← セル選択・Wire 操作
  └─ PaneContainer
       └─ useRectangleSelection() ← 矩形選択
       └─ GridView
            └─ useGridDrag()      ← ドラッグパン
```

変更後:

```
CircuitContainer
  └─ PaneContainer
       └─ useGridInteraction()  ← すべて統合
       └─ GridView              ← ハンドラを props で受け取るのみ
```

### PaneContainer の変更

`useGridInteraction` を呼び出し、結果を `GridView` に渡す。

**変更前** の主要部分:
```tsx
const { selectionRect, handlers: selectionHandlers } = useRectangleSelection(...);
return (
  <GridView
    selectionHandlers={selectionHandlers}
    onCellClick={onCellClick}
    ...
  />
);
```

**変更後:**
```tsx
const interaction = useGridInteraction({
  mode, circuitInput, setCircuitInput, circuit, svgRef, cellSize, offset, setOffset,
  onPlaceModule,
});
return (
  <GridView
    containerHandlers={interaction.containerHandlers}
    svgHandlers={interaction.svgHandlers}
    handleCellClick={interaction.handleCellClick}
    isDragging={interaction.isDragging}
    selectedCells={interaction.selectedCells}
    selectionRect={interaction.selectionRect}
    ...
  />
);
```

### GridView の変更

`useGridDrag` の呼び出しを削除。イベントハンドラはすべて props から受け取る。

**変更前:**
```tsx
const { isDragging, handlers } = useGridDrag();
// ...
<div onMouseDown={handlers.onMouseDown} ...>
  <svg onClick={() => onCellClick(...)} onMouseDown={selectionHandlers?.onMouseDown} ...>
    <rect onClick={(e) => { e.stopPropagation(); onCellClick(...); }} />
  </svg>
</div>
```

**変更後:**
```tsx
// useGridDrag() の呼び出しを削除
// props から受け取る
<div onMouseDown={containerHandlers.onMouseDown} ...>
  <svg
    onClick={() => handleCellClick({ x: 0, y: 0 }, false)}
    onMouseDown={svgHandlers.onMouseDown}
    onMouseMove={svgHandlers.onMouseMove}
    onMouseUp={svgHandlers.onMouseUp}
  >
    <rect onClick={(e) => { e.stopPropagation(); handleCellClick(...); }} />
  </svg>
</div>
```

### CircuitContainer の変更

`useCellSelection` の呼び出しを削除。セル選択状態と `handleCellClick` は `PaneContainer` 内の `useGridInteraction` が管理するため、props として渡す必要がなくなる。

**変更前:**
```tsx
const { selectedCells, handleCellClick, clearSelection } = useCellSelection(...);
const mergedSelectedCells = mode === 'view' ? viewSelectedCells : selectedCells;
return (
  <PaneContainer
    onCellClick={handleCellClick}
    selectedCells={mergedSelectedCells}
    ...
  />
);
```

**変更後:**
```tsx
// useCellSelection の呼び出しを削除
// PaneContainer が useGridInteraction を内部で呼び出すため、
// onCellClick / selectedCells props は不要
return (
  <PaneContainer
    mode={mode}
    circuitInput={circuitInput}
    setCircuitInput={setCircuitInput}
    onPlaceModule={handlePlaceModule}
    ...
  />
);
```

### GridView の props 変更

| 変更前 | 変更後 |
|---|---|
| `onCellClick` | `handleCellClick`（名称変更を検討するが動作は同等） |
| `selectionHandlers?` (optional) | `svgHandlers` (required) |
| — | `containerHandlers` (新規) |
| — | `isDragging` (新規、以前は内部 state) |

`useGridDrag` の内部状態だった `isDragging` が props 経由になるため、GridView は状態を持たなくなり、純粋な表示コンポーネントに近づく。

### PaneContainer の props 変更

| 変更前 | 変更後 |
|---|---|
| `onCellClick` | 削除（内部管理） |
| `selectedCells` | 削除（内部管理） |
| — | `circuitInput` (新規) |
| — | `setCircuitInput` (新規) |
| — | `onPlaceModule?` (新規) |
