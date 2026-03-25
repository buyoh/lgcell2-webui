# シミュレーション統合

## Wasm API

`src/web/libs/lgcell2-core/` に配置済みの wasm モジュールが提供するステートフルな `WasmSimulator` クラスを使用する。

### WasmSimulator の主要メソッド

| メソッド | 説明 |
|---|---|
| `new WasmSimulator(input)` | `WasmCircuitInput` から構築 |
| `WasmSimulator.fromJson(json)` | JSON文字列から構築（後方互換） |
| `run(ticks)` | 指定tick数を実行し `WasmTickResult` を返す |
| `runSteps(max_steps)` | 最大 max_steps セル分だけ処理（UI フリーズ防止用） |
| `getState()` | 全セルの状態を `WasmCellState[]` で返す |
| `getCell(x, y)` | 指定セルの値を取得 |
| `setCell(x, y, value)` | 指定セルの値を設定（入力注入用） |
| `currentTick` | 現在のtick番号（getter） |
| `free()` | メモリ解放 |

### レガシー関数（今回は不使用）

`simulate(circuit_json, ticks)` と `simulate_n(circuit_json, ticks)` も存在するが、ステートレスで履歴JSON文字列を返すレガシーAPI。`WasmSimulator` を優先して使用する。

## シミュレーションサービス

**ファイル**: `src/web/services/simulationService.ts`

`WasmSimulator` のライフサイクル管理とユーティリティを提供する薄いラッパー。

### 責務

- `WasmSimulator` インスタンスの生成・破棄
- `WasmCellState[]` → `CellStateMap` 変換

```typescript
/** WasmSimulator を生成する */
function createSimulator(input: WasmCircuitInput): WasmSimulator;

/** WasmCellState[] を CellStateMap に変換する */
function toCellStateMap(cells: WasmCellState[]): CellStateMap;
```

## シミュレーション制御フック

**ファイル**: `src/web/hooks/useSimulation.ts`

### インターフェース

```typescript
interface UseSimulationReturn {
  status: SimulationStatus;
  currentTick: number;
  cellStates: CellStateMap;
  start: () => void;
  pause: () => void;
  reset: () => void;
}

function useSimulation(circuitInput: WasmCircuitInput): UseSimulationReturn;
```

### インクリメンタルシミュレーション方式

`WasmSimulator` がステートフルであるため、1tickずつインクリメンタルに実行する。

1. **初期化**: `new WasmSimulator(circuitInput)` でシミュレータを生成、`getState()` で初期状態を表示
2. **開始**: `setInterval` (200ms) で毎回 `simulator.run(1)` を実行し、`WasmTickResult.cells` からセル状態を更新
3. **一時停止**: interval を停止、シミュレータの状態は保持される
4. **リセット**: interval を停止、シミュレータを再生成（`new WasmSimulator(circuitInput)`）、全セルが0の初期状態に戻る

### 定数

```typescript
const TICK_INTERVAL_MS = 200;  // 0.2秒ごとの状態遷移
```

### 状態遷移図

```
              start()
  stopped ──────────→ running
     ↑                  │  ↑
     │ reset()   pause()│  │ start()
     │                  ↓  │
     └──────────── paused
        reset()
```

### シミュレータのライフサイクル

```
circuitInput 変更 or reset()
         │
         ▼
  new WasmSimulator(input)  ← 古いインスタンスは free()
         │
         ▼
     getState() → 初期状態表示
         │
         ▼ start()
  ┌─────────────┐
  │ setInterval  │
  │  run(1)      │──→ WasmTickResult → CellStateMap → UI更新
  │  200ms       │
  └──────┬──────┘
         │ pause() / reset()
         ▼
    clearInterval
```

## Jotai Atoms

**ファイル**: `src/web/stores/circuitAtom.ts`

既存の `counterAtom.ts` を置き換え（または新規作成）。

### Atoms

```typescript
/** 回路入力データ（ソース） */
const circuitInputAtom = atom<WasmCircuitInput>(defaultCircuitJson);

/** パース済み回路データ（描画用、derived） */
const circuitAtom = atom<Circuit>((get) => parseCircuit(get(circuitInputAtom)));
```

シミュレーション状態（`WasmSimulator` インスタンス、実行状態）は `useSimulation` フック内で `useState` / `useRef` で管理する。Jotai atom にする必要はない（シミュレーション状態を他のコンポーネントから参照する要件がないため）。

## default-circuit.json の読み込み

`default-circuit.json` は静的 import で読み込む:

```typescript
import defaultCircuitJson from '../resources/default-circuit.json';
```

Vite の JSON import 機能により、ビルド時にオブジェクトとして解決される。`WasmCircuitInput` 型として利用可能。
