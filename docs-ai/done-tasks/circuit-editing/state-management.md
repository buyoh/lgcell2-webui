# 状態管理設計

## Atom 設計

### 新規 Atom: `editorAtom.ts`

`src/web/stores/editorAtom.ts` にエディタ関連の状態を定義する。

```typescript
import { atom } from 'jotai';
import type { EditorMode, Pos } from '../types/circuit';

/** 現在のエディタモード */
export const editorModeAtom = atom<EditorMode>('view');

/** 選択中のセル（最大2つ） */
export const selectedCellsAtom = atom<Pos[]>([]);
```

### 既存 Atom の変更: `circuitAtom.ts`

`circuitInputAtom` を書き込み可能にするため、現状のまま使う（`atom<WasmCircuitInput>(...)` は既に read-write）。

回路データの変更は `circuitInputAtom` を `set` で更新する。`circuitAtom` は derived atom のため、自動的に再計算される。

## 型定義の追加

`src/web/types/circuit.ts` に以下を追加:

```typescript
/** エディタのモード */
export type EditorMode = 'view' | 'positive' | 'negative' | 'delete';
```

## カスタムフック: `useCellSelection`

`src/web/hooks/useCellSelection.ts` にセル選択とWire操作のロジックを集約する。

### 責務

- セルクリック時の選択状態管理
- 2つ目のセル選択時の Wire 追加/削除の実行
- 選択状態のクリア

### インターフェース

```typescript
interface UseCellSelectionResult {
  selectedCells: Pos[];
  handleCellClick: (pos: Pos, cellExists: boolean) => void;
  clearSelection: () => void;
}

function useCellSelection(
  mode: EditorMode,
  circuitInput: WasmCircuitInput,
  setCircuitInput: (input: WasmCircuitInput) => void
): UseCellSelectionResult;
```

### ロジックフロー

```
handleCellClick(pos, cellExists)
├── mode === 'view' → return（何もしない）
├── !cellExists → clearSelection()
├── pos が selectedCells に含まれる → その pos を selectedCells から除去
├── selectedCells.length === 0 → selectedCells = [pos]
└── selectedCells.length === 1
    ├── mode === 'positive' → addWire(src, pos, 'positive')
    ├── mode === 'negative' → addWire(src, pos, 'negative')
    └── mode === 'delete' → removeWire(src, pos)
    └── clearSelection()
```

### Wire 操作の実装

```typescript
function addWire(
  circuitInput: WasmCircuitInput,
  src: Pos,
  dst: Pos,
  kind: WireKind
): WasmCircuitInput {
  // 同じ Wire が既に存在する場合は変更しない
  const exists = circuitInput.wires.some(
    (w) => w.src[0] === src.x && w.src[1] === src.y &&
           w.dst[0] === dst.x && w.dst[1] === dst.y &&
           w.kind === kind
  );
  if (exists) return circuitInput;

  return {
    ...circuitInput,
    wires: [
      ...circuitInput.wires,
      { src: [src.x, src.y], dst: [dst.x, dst.y], kind },
    ],
  };
}

function removeWire(
  circuitInput: WasmCircuitInput,
  src: Pos,
  dst: Pos
): WasmCircuitInput {
  const filtered = circuitInput.wires.filter(
    (w) => !(w.src[0] === src.x && w.src[1] === src.y &&
             w.dst[0] === dst.x && w.dst[1] === dst.y)
  );
  if (filtered.length === circuitInput.wires.length) return circuitInput;

  return { ...circuitInput, wires: filtered };
}
```

## コンポーネントのデータフロー

```
CircuitContainer
├── useAtom(editorModeAtom) → mode, setMode
├── useAtom(circuitInputAtom) → circuitInput, setCircuitInput
├── useAtomValue(circuitAtom) → circuit
├── useCellSelection(mode, circuitInput, setCircuitInput) → selectedCells, handleCellClick
│
├── <Toolbar mode={mode} onModeChange={setMode} />
├── <GridView
│     circuit={circuit}
│     cellStates={cellStates}
│     selectedCells={selectedCells}
│     onCellClick={handleCellClick}
│   />
└── <ExecutionPanel ... />
```

### Toolbar

```typescript
interface ToolbarProps {
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
}
```

内部状態を持たず、props で制御される。ボタンは4つ: View, Positive, Negative, Delete。

### GridView

```typescript
interface GridViewProps {
  circuit: Circuit;
  cellStates: CellStateMap;
  selectedCells: Pos[];
  onCellClick: (pos: Pos, cellExists: boolean) => void;
}
```

- `selectedCells` に含まれるセルは強調表示する
- セルの `<rect>` にクリックハンドラを設定
- 右クリックはスクロール用（useGridDrag）
