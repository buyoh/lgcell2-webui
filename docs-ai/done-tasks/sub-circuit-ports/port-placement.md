# Phase 2: サブ回路グリッドでのポート端子表示・配置

## 概要

サブ回路編集時にグリッド上で `sub_input` / `sub_output` 端子の位置を視覚的に表示し、端子列を再配置するためのエディタモードを追加する。メイン回路ではこのUIは無効化される。

## 設計

### データモデル

#### SubPorts 型

`src/web/types/circuit.ts` に追加:

```typescript
/** サブ回路のポート端子情報（描画用） */
export interface SubPorts {
  inputPorts: Pos[];
  outputPorts: Pos[];
}
```

#### Circuit 型の拡張

```typescript
export interface Circuit {
  cells: Pos[];
  wires: Wire[];
  bounds: GridBounds;
  modules: ModuleRect[];
  subPorts?: SubPorts;  // 追加: サブ回路編集時のみ存在
}
```

#### EditorMode の拡張

```typescript
export type EditorMode =
  | 'view'
  | 'positive'
  | 'negative'
  | 'delete'
  | 'place-sub'
  | 'place-input-port'    // 追加
  | 'place-output-port';  // 追加
```

`place-input-port` / `place-output-port` はサブ回路のタブが開かれているときのみ有効にする。

### parseCircuit の拡張

`src/web/services/circuitParser.ts`:

現在 `parseCircuit` は `WasmCircuitInput` を受け取る。サブ回路の `sub_input` / `sub_output` は `WasmSubCircuitInput` に含まれるが、`resolveCircuitInput` が返す `WasmCircuitInput` には含まれていない。

#### 方針: parseCircuit に subPorts を渡す

`parseCircuit` の引数を拡張するか、あるいは別経路で `subPorts` を `Circuit` に注入する。

`circuitAtom` を変更し、サブ回路編集時に `subPorts` を付与する:

```typescript
// src/web/stores/circuitAtom.ts

export const circuitAtom = atom<Circuit>((get) => {
  const circuitInput = get(circuitInputAtom);
  const parsed = parseCircuit(circuitInput);

  // サブ回路編集時は subPorts を付与
  const ref = get(activeCircuitRefAtom);
  if (ref && !ref.main) {
    const project = get(projectAtom);
    const sub = project.sub_circuits?.get(ref.id);
    if (sub) {
      return {
        ...parsed,
        subPorts: {
          inputPorts: sub.sub_input.map(([x, y]) => ({ x, y })),
          outputPorts: sub.sub_output.map(([x, y]) => ({ x, y })),
        },
      };
    }
  }
  return parsed;
});
```

**注意**: `subPorts` のセル座標も `cells` に含め、bounds 計算の対象にする必要がある。`parseCircuit` 自体を変更するか、`circuitAtom` で後処理としてマージする。後処理でマージする方が変更が局所的。

```typescript
// subPorts のセルを cells に追加し、bounds を再計算
if (sub) {
  const portCells = [
    ...sub.sub_input.map(([x, y]) => ({ x, y })),
    ...sub.sub_output.map(([x, y]) => ({ x, y })),
  ];
  const allCells = [...parsed.cells, ...portCells];
  // 重複除去
  const cellSet = new Set(allCells.map(c => `${c.x},${c.y}`));
  const uniqueCells = [...cellSet].map(k => {
    const [x, y] = k.split(',').map(Number);
    return { x, y };
  });
  const bounds = computeBounds(uniqueCells);
  return { ...parsed, cells: uniqueCells, bounds, subPorts: { ... } };
}
```

### GridView の端子描画

`src/web/components/GridView.tsx` に、`circuit.subPorts` が存在する場合の端子マーカー描画を追加。

#### 描画仕様

入力端子と出力端子をセルの上に半透明のオーバーレイとして描画する。

| 要素 | 色 |
|---|---|
| 入力端子マーカー | `rgba(34, 197, 94, 0.3)` (緑系) ストローク: `#22c55e` |
| 出力端子マーカー | `rgba(239, 68, 68, 0.3)` (赤系) ストローク: `#ef4444` |
| 入力端子ラベル | `IN` テキスト、`#22c55e` |
| 出力端子ラベル | `OUT` テキスト、`#ef4444` |

```tsx
{/* サブ回路ポート端子 */}
{circuit.subPorts && (
  <>
    {circuit.subPorts.inputPorts.map((port, i) => {
      const { x, y } = gridToSvg(port.x, port.y, cellSize);
      const { cx, cy } = cellCenter(port.x, port.y, cellSize);
      return (
        <g key={`sub-input-${i}`}>
          <rect
            x={x} y={y} width={cellSize} height={cellSize}
            fill="rgba(34, 197, 94, 0.3)"
            stroke="#22c55e" strokeWidth={2}
            pointerEvents="none"
          />
          {showLabels && (
            <text x={cx} y={cy - 8} textAnchor="middle"
              fontSize="9" fontWeight="bold" fill="#22c55e">
              IN
            </text>
          )}
        </g>
      );
    })}
    {circuit.subPorts.outputPorts.map((port, i) => {
      const { x, y } = gridToSvg(port.x, port.y, cellSize);
      const { cx, cy } = cellCenter(port.x, port.y, cellSize);
      return (
        <g key={`sub-output-${i}`}>
          <rect
            x={x} y={y} width={cellSize} height={cellSize}
            fill="rgba(239, 68, 68, 0.3)"
            stroke="#ef4444" strokeWidth={2}
            pointerEvents="none"
          />
          {showLabels && (
            <text x={cx} y={cy - 8} textAnchor="middle"
              fontSize="9" fontWeight="bold" fill="#ef4444">
              OUT
            </text>
          )}
        </g>
      );
    })}
  </>
)}
```

描画順序: グリッドセル → ポートマーカー → モジュール境界 → ワイヤ

### Toolbar の拡張

サブ回路編集時にポート配置ボタンを追加する。

#### ToolbarProps の拡張

```typescript
export interface ToolbarProps {
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  cellSize: number;
  onCellSizeChange: (size: number) => void;
  subCircuitNames: string[];
  placementTarget: string | null;
  onPlacementTargetChange: (name: string | null) => void;
  isSubCircuit: boolean;  // 追加: 現在の編集対象がサブ回路か
}
```

#### ポート配置ボタン

`isSubCircuit === true` の場合のみ表示する追加ボタン:

```
[View] [Positive] [Negative] [Delete] [Place▼] Sub: [inv ▼]  | [Input Port] [Output Port]
```

```typescript
const PORT_MODES: { value: EditorMode; label: string }[] = [
  { value: 'place-input-port', label: 'Input Port' },
  { value: 'place-output-port', label: 'Output Port' },
];
```

- `isSubCircuit === false` の場合: ポート配置ボタンは非表示
- ボタンクリック → mode を `place-input-port` または `place-output-port` に切り替え

### 端子配置ロジック

#### useCellSelection の拡張

`src/web/hooks/useCellSelection.ts`:

`place-input-port` / `place-output-port` モードでのクリック処理を追加。

```typescript
case 'place-input-port':
  onPlaceInputPort?.(clickedPos);
  break;
case 'place-output-port':
  onPlaceOutputPort?.(clickedPos);
  break;
```

#### コールバック型

```typescript
export interface UseCellSelectionOptions {
  // 既存
  onPlaceModule?: (pos: Pos) => void;
  // 追加
  onPlaceInputPort?: (pos: Pos) => void;
  onPlaceOutputPort?: (pos: Pos) => void;
}
```

#### 配置ロジック（projectAtom.ts に追加）

```typescript
/**
 * サブ回路の入力ポート列を再配置する。
 * 指定された topLeft を先頭として、現在のポート数分の連続座標を生成する。
 * ポート列制約: 同一 x、連続 y。
 */
export function relocateSubInput(
  project: WasmCircuitInput,
  subCircuitId: string,
  topLeft: Pos
): WasmCircuitInput {
  const subs = new Map(project.sub_circuits ?? new Map());
  const sub = subs.get(subCircuitId);
  if (!sub) return project;

  const count = sub.sub_input.length;
  const newInput: [number, number][] = Array.from(
    { length: count },
    (_, i) => [topLeft.x, topLeft.y + i]
  );

  subs.set(subCircuitId, { ...sub, sub_input: newInput });
  return { ...project, sub_circuits: subs };
}

/**
 * サブ回路の出力ポート列を再配置する。
 */
export function relocateSubOutput(
  project: WasmCircuitInput,
  subCircuitId: string,
  topLeft: Pos
): WasmCircuitInput {
  const subs = new Map(project.sub_circuits ?? new Map());
  const sub = subs.get(subCircuitId);
  if (!sub) return project;

  const count = sub.sub_output.length;
  const newOutput: [number, number][] = Array.from(
    { length: count },
    (_, i) => [topLeft.x, topLeft.y + i]
  );

  subs.set(subCircuitId, { ...sub, sub_output: newOutput });
  return { ...project, sub_circuits: subs };
}
```

#### バリデーション

配置時にポート列制約を検証する:

```typescript
/**
 * ポート再配置のバリデーション。null なら有効、string ならエラーメッセージ。
 */
export function validatePortRelocation(
  sub: WasmSubCircuitInput,
  portType: 'input' | 'output',
  topLeft: Pos
): string | null {
  if (portType === 'output') {
    // 出力列 x > 入力列 x
    if (sub.sub_input.length > 0 && topLeft.x <= sub.sub_input[0][0]) {
      return '出力ポートは入力ポートより右に配置してください';
    }
  }
  if (portType === 'input') {
    // 入力列 x < 出力列 x
    if (sub.sub_output.length > 0 && topLeft.x >= sub.sub_output[0][0]) {
      return '入力ポートは出力ポートより左に配置してください';
    }
  }
  return null;
}
```

### CircuitContainer の統合

`src/web/containers/CircuitContainer.tsx`:

```typescript
// サブ回路かどうか判定
const isSubCircuit = activeCircuitRef ? !activeCircuitRef.main : false;

// ポート配置ハンドラ
const handlePlaceInputPort = useCallback(
  (pos: Pos) => {
    if (!activeCircuitRef || activeCircuitRef.main) return;
    const sub = project.sub_circuits?.get(activeCircuitRef.id);
    if (!sub) return;

    const error = validatePortRelocation(sub, 'input', pos);
    if (error) { setErrorMessage(error); return; }

    setProject(relocateSubInput(project, activeCircuitRef.id, pos));
  },
  [activeCircuitRef, project, setProject]
);

const handlePlaceOutputPort = useCallback(
  (pos: Pos) => {
    if (!activeCircuitRef || activeCircuitRef.main) return;
    const sub = project.sub_circuits?.get(activeCircuitRef.id);
    if (!sub) return;

    const error = validatePortRelocation(sub, 'output', pos);
    if (error) { setErrorMessage(error); return; }

    setProject(relocateSubOutput(project, activeCircuitRef.id, pos));
  },
  [activeCircuitRef, project, setProject]
);
```

Toolbar に `isSubCircuit` を渡す:

```tsx
<Toolbar
  ...
  isSubCircuit={isSubCircuit}
/>
```

モード切替のガード: サブ回路でないのに `place-input-port` / `place-output-port` になった場合、`view` にリセットする。

```typescript
useEffect(() => {
  if (!isSubCircuit && (mode === 'place-input-port' || mode === 'place-output-port')) {
    setMode('view');
  }
}, [isSubCircuit, mode, setMode]);
```

## テスト

### projectAtom.spec.ts

- `relocateSubInput`: 入力ポート列の再配置が正しく動作すること
- `relocateSubOutput`: 出力ポート列の再配置が正しく動作すること
- `validatePortRelocation`: 出力列 > 入力列の制約違反検出

### circuitAtom.spec.ts（新規または既存に追加）

- サブ回路表示時に `subPorts` が Circuit に含まれること
- メイン回路表示時に `subPorts` が undefined であること

### GridView.spec.tsx

- `subPorts` が存在する場合に端子マーカーが描画されること
- `subPorts` が undefined の場合に端子マーカーが描画されないこと

### Toolbar.spec.tsx

- `isSubCircuit=true` でポート配置ボタンが表示されること
- `isSubCircuit=false` でポート配置ボタンが非表示であること

### useCellSelection.spec.ts

- `place-input-port` モードで `onPlaceInputPort` コールバックが呼ばれること
- `place-output-port` モードで `onPlaceOutputPort` コールバックが呼ばれること

## 変更対象ファイル

| ファイル | 変更内容 |
|---|---|
| `src/web/types/circuit.ts` | `SubPorts` 型追加、`EditorMode` 拡張、`Circuit` 拡張 |
| `src/web/stores/circuitAtom.ts` | `circuitAtom` でサブ回路 subPorts を付与 |
| `src/web/stores/projectAtom.ts` | `relocateSubInput`, `relocateSubOutput`, `validatePortRelocation` 追加 |
| `src/web/components/GridView.tsx` | 端子マーカー描画追加 |
| `src/web/components/Toolbar.tsx` | `isSubCircuit` prop 追加、ポート配置ボタン |
| `src/web/hooks/useCellSelection.ts` | ポート配置モードのクリック処理追加 |
| `src/web/containers/CircuitContainer.tsx` | ポート配置ハンドラの統合、isSubCircuit 判定 |
| `src/web/styles/colors.ts` | 端子マーカー色の定数追加（任意） |
