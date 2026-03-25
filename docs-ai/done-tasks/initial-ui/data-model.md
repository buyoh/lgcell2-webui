# データモデル

## Wasm 提供の型

`src/web/libs/lgcell2-core/lgcell2_core.d.ts` で定義される型をそのまま利用する。独自の重複定義は行わない。

### 主要な型

```typescript
/** ワイヤの極性 */
type WasmWireKind = 'positive' | 'negative';

/** ワイヤ入力 */
interface WasmWireInput {
  src: [number, number];
  dst: [number, number];
  kind: WasmWireKind;
}

/** ジェネレーター入力 */
interface WasmGeneratorInput {
  target: [number, number];
  pattern: string;
  loop?: boolean;
}

/** 回路入力全体 */
interface WasmCircuitInput {
  wires: WasmWireInput[];
  generators?: WasmGeneratorInput[];
}

/** 単一セルの状態 */
interface WasmCellState {
  x: number;
  y: number;
  value: boolean;
}

/** tick 実行後の結果 */
interface WasmTickResult {
  tick: number;
  cells: WasmCellState[];
}

/** ステップ分割実行の結果 */
interface WasmStepRunResult {
  steps_executed: number;
  ticks_completed: number;
  completed: boolean;
}
```

## アプリケーション固有の型

`src/web/types/circuit.ts` に配置する。Wasm 型を補完するアプリケーション層の型定義。

```typescript
/** グリッド座標 */
export interface Pos {
  x: number;
  y: number;
}

/** パース済みワイヤ */
export interface Wire {
  src: Pos;
  dst: Pos;
  kind: WasmWireKind;
}

/** グリッドの範囲 */
export interface GridBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** パース済み回路データ（描画用） */
export interface Circuit {
  cells: Pos[];
  wires: Wire[];
  bounds: GridBounds;
}

/** セル座標をキーとした状態マップ。キーは "x,y" 形式の文字列 */
export type CellStateMap = Map<string, boolean>;

/** シミュレーションの実行状態 */
export type SimulationStatus = 'stopped' | 'running' | 'paused';
```

## 回路データのパース

`WasmCircuitInput` → `Circuit` の変換ロジック。`src/web/services/circuitParser.ts` に配置する。

### アルゴリズム

1. `wires` 配列を走査し、各ワイヤの `src` と `dst` を `Pos` に変換
2. 全ワイヤの端点からユニークなセル座標を収集
3. グリッド範囲（minX, maxX, minY, maxY）を計算
4. `Circuit` オブジェクトを返す

### セル座標のユニーク化

`"x,y"` 形式の文字列キーで `Set` を使い重複排除する。

```typescript
function posKey(pos: Pos): string {
  return `${pos.x},${pos.y}`;
}
```

### default-circuit.json の例

```json
{
  "wires": [
    { "src": [0, 0], "dst": [1, 0], "kind": "positive" },
    { "src": [1, 0], "dst": [0, 0], "kind": "negative" }
  ]
}
```

パース結果:
- cells: `[(0,0), (1,0)]`
- wires: `[{src:(0,0), dst:(1,0), kind:"positive"}, {src:(1,0), dst:(0,0), kind:"negative"}]`
- bounds: `{minX:0, maxX:1, minY:0, maxY:0}`

## WasmCellState → CellStateMap 変換

`WasmSimulator.getState()` の戻り値 `WasmCellState[]` を `CellStateMap` に変換するユーティリティ。

```typescript
function toCellStateMap(cells: WasmCellState[]): CellStateMap {
  const map = new Map<string, boolean>();
  for (const cell of cells) {
    map.set(`${cell.x},${cell.y}`, cell.value);
  }
  return map;
}
```

フォーマットは wasm 側で型付きで返されるため、パース不要。
