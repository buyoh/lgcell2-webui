# シミュレーション統合

## Wasm API

`src/web/libs/lgcell2-core/` に配置済みの wasm モジュールが提供する API:

```typescript
// simulate_n: 回路JSONをticks回シミュレーションし、履歴JSONを返す
function simulate_n(circuit_json: string, ticks: number): string;
```

- 入力: 回路JSON文字列、tick数
- 出力: シミュレーション履歴のJSON文字列
- シミュレーションは常に全セル=0 の初期状態から開始される
- 状態のインクリメンタルな更新は不可（Simulator オブジェクトは wasm 内部で完結）

## シミュレーションサービス

**ファイル**: `src/web/services/simulationService.ts`

wasm 呼び出しをラップし、TypeScript の型で返す。

### インターフェース

```typescript
/**
 * 回路をNティック分シミュレーションし、各ティックのスナップショットを返す
 */
function runSimulation(circuitJson: CircuitJson, ticks: number): TickSnapshot[];
```

### 処理フロー

1. `CircuitJson` を `JSON.stringify` で文字列化
2. `simulate_n(json_string, ticks)` を呼び出し
3. 戻り値のJSON文字列をパース
4. `TickSnapshot[]` に正規化して返す

### 出力フォーマットの検証

実装前に wasm モジュールの出力フォーマットを実際に実行して確認する。パース処理はフォーマットに合わせて調整する。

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

function useSimulation(circuit: Circuit, circuitJson: CircuitJson): UseSimulationReturn;
```

### バッチシミュレーション＋リプレイ方式

wasm API はインクリメンタルなシミュレーションをサポートしないため、以下の方式を採用する:

1. **開始時**: `simulate_n(circuit_json, BATCH_SIZE)` でバッチ実行し、スナップショット配列をキャッシュ
2. **再生**: `setInterval` (200ms) で currentTick をインクリメントし、対応するスナップショットを表示
3. **バッチ末尾到達時**: 追加バッチを `simulate_n(circuit_json, total_ticks)` で取得（全体を再計算）
4. **一時停止**: interval を停止、currentTick を保持
5. **リセット**: interval を停止、currentTick=0、cellStates を全セル0 に戻す

### 定数

```typescript
const TICK_INTERVAL_MS = 200;  // 0.2秒ごとの状態遷移
const BATCH_SIZE = 200;        // 一度にシミュレーションするtick数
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

## Jotai Atoms

**ファイル**: `src/web/stores/circuitAtom.ts`

既存の `counterAtom.ts` を置き換え（または新規作成）。

### Atoms

```typescript
/** 回路JSON（ソースデータ） */
const circuitJsonAtom = atom<CircuitJson>(defaultCircuitJson);

/** パース済み回路データ（derived） */
const circuitAtom = atom<Circuit>((get) => parseCircuit(get(circuitJsonAtom)));
```

シミュレーション状態は `useSimulation` フック内で `useState` / `useRef` で管理する。Jotai atom にする必要はない（シミュレーション状態を他のコンポーネントから参照する要件がないため）。

## default-circuit.json の読み込み

`default-circuit.json` は静的 import で読み込む:

```typescript
import defaultCircuitJson from '../resources/default-circuit.json';
```

Vite の JSON import 機能により、ビルド時にオブジェクトとして解決される。
