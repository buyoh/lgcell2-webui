# データモデル

## TypeScript 型定義

`src/web/types/circuit.ts` に配置する。

### 回路データの型

```typescript
/** ワイヤの極性 */
export type WireKind = 'positive' | 'negative';

/** グリッド座標 */
export interface Pos {
  x: number;
  y: number;
}

/** JSON上のワイヤ表現 */
export interface WireJson {
  src: [number, number];
  dst: [number, number];
  kind: WireKind;
}

/** JSON入力フォーマット */
export interface CircuitJson {
  wires: WireJson[];
}

/** パース済みワイヤ */
export interface Wire {
  src: Pos;
  dst: Pos;
  kind: WireKind;
}

/** グリッドの範囲 */
export interface GridBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** パース済み回路データ */
export interface Circuit {
  cells: Pos[];
  wires: Wire[];
  bounds: GridBounds;
}
```

### シミュレーション状態の型

```typescript
/** セル座標をキーとした状態マップ。キーは "x,y" 形式の文字列 */
export type CellStateMap = Map<string, boolean>;

/** 1tickのスナップショット */
export interface TickSnapshot {
  tick: number;
  cells: CellStateMap;
}

/** シミュレーションの実行状態 */
export type SimulationStatus = 'stopped' | 'running' | 'paused';
```

## 回路データのパース

`CircuitJson` → `Circuit` の変換ロジック。`src/web/services/circuitParser.ts` に配置する。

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

## Wasm 出力のパース

`simulate_n` の戻り値（JSON文字列）をパースし `TickSnapshot[]` に変換する。正確なフォーマットは wasm モジュールの実行結果から確定させる必要がある。

想定フォーマット（要検証）:

```json
[
  {
    "tick": 0,
    "cells": [
      { "pos": [0, 0], "value": false },
      { "pos": [1, 0], "value": true }
    ]
  }
]
```

パース処理は `src/web/services/simulationService.ts` 内で行う。
