# マルチ回路シミュレーション

## 概要

シミュレーション実行時、すべてのパネルの回路が同時にシミュレートされる。各回路は独立した `ISimulator` インスタンスで実行され、全シミュレータが同一タイミングでティックする。

## 現状

```typescript
// useSimulation.ts の現在のインターフェース
function useSimulation(factory: ISimulatorFactory): {
  status: SimulationStatus;
  currentTick: number;
  cellStates: CellStateMap;
  start: () => void;
  pause: () => void;
  reset: () => void;
}
```

- 単一の `ISimulator` インスタンス
- 単一の回路（`circuitInputAtom`）から生成
- 200ms ごとに1ティック
- `cellStates: CellStateMap` は単一のマップ

## 設計方針

### インターフェースの変更

```typescript
// 変更後
function useSimulation(factory: ISimulatorFactory): {
  status: SimulationStatus;
  currentTick: number;
  getCellStates: (panelId: PanelId) => CellStateMap;
  start: () => void;
  pause: () => void;
  reset: () => void;
}
```

**変更点:**

- `cellStates` → `getCellStates(panelId)`: パネルごとの CellStateMap を取得する関数に変更
- `status`, `currentTick` はグローバル（全パネル共通）のまま

### 内部状態の変更

```typescript
// 変更前
const [simulator, setSimulator] = useState<ISimulator | null>(null);
const [cellStates, setCellStates] = useState<CellStateMap>(new Map());

// 変更後
const [simulators, setSimulators] = useState<Map<PanelId, ISimulator>>(new Map());
const [cellStatesMap, setCellStatesMap] = useState<Map<PanelId, CellStateMap>>(new Map());
```

### start() の変更

すべてのパネルの `circuitInput` を取得し、各パネルごとにシミュレータを生成する。

```typescript
const start = useCallback(() => {
  if (status !== 'stopped') {
    setStatus('running');
    return;
  }

  // 全パネルの回路データを取得
  const panels = store.get(panelsAtom);

  // 各パネルごとにシミュレータを生成
  const newSimulators = new Map<PanelId, ISimulator>();
  for (const panel of panels) {
    newSimulators.set(panel.id, factory.create(panel.circuitInput));
  }
  setSimulators(newSimulators);

  setStatus('running');
  setCurrentTick(0);
  setCellStatesMap(new Map());
}, [status, factory]);
```

**注意:** `useSimulation` は `panelsAtom` を直接読み取る必要がある。`useAtomValue(panelsAtom)` だとパネル変更で毎回再レンダリングされるため、`store.get(panelsAtom)` で `start()` 呼び出し時にのみ読み取る。Jotai の `useStore()` フックでストアを取得する。

### tick 処理の変更

すべてのシミュレータに対して `run(1)` を実行し、各パネルの cellStates を更新する。

```typescript
// tick 処理（setInterval コールバック内）
const newCellStatesMap = new Map<PanelId, CellStateMap>();
for (const [panelId, simulator] of simulators) {
  simulator.run(1);
  const states = simulator.getState();
  newCellStatesMap.set(panelId, toCellStateMap(states));
}
setCellStatesMap(newCellStatesMap);
setCurrentTick(prev => prev + 1);
```

### reset() の変更

すべてのシミュレータを解放する。

```typescript
const reset = useCallback(() => {
  for (const simulator of simulators.values()) {
    simulator.free();
  }
  setSimulators(new Map());
  setCellStatesMap(new Map());
  setStatus('stopped');
  setCurrentTick(0);
}, [simulators]);
```

### getCellStates の実装

```typescript
const getCellStates = useCallback((panelId: PanelId): CellStateMap => {
  return cellStatesMap.get(panelId) ?? new Map();
}, [cellStatesMap]);
```

## シミュレーション中のパネル操作

| 操作 | 動作 | 理由 |
| --- | --- | --- |
| パネル追加 | シミュレーションをリセット | 新パネルのシミュレータが存在せず、ティック数の不整合が発生するため |
| パネル削除 | シミュレーションをリセット | 削除パネルのシミュレータを中途で解放する複雑さを回避 |
| 回路編集 | 次の start() 時に反映 | 現行と同じ動作。実行中の回路変更は反映されない |

**リセットの実装:** パネル追加・削除を行うハンドラ（`CircuitContainer` 内）で、シミュレーション実行中（`status !== 'stopped'`）の場合に `reset()` を呼び出す。

## CircuitContainer への影響

```typescript
// CircuitContainer 内の変更
const activePanelId = useAtomValue(activePanelIdAtom);
const { getCellStates, status, currentTick, start, pause, reset } = useSimulation(factory);

// アクティブパネルの cellStates を取得して GridView に渡す
const cellStates = getCellStates(activePanelId);
```

## ISimulatorFactory / ISimulator への影響

**変更なし。** 既存のインターフェースで十分。`factory.create(circuitInput)` を各パネルの回路で呼び出すだけで、複数のシミュレータインスタンスを生成できる。

## テスト方針

### 新規テストケース（useSimulation.spec.tsx に追加）

1. **複数パネルの同時シミュレーション:** 2つのパネルを作成し、start → tick → 各パネルの getCellStates で独立した結果を検証
2. **パネルごとに異なる回路:** 各パネルに異なる回路を設定し、シミュレーション結果が回路に対応することを検証
3. **getCellStates の存在しないパネル ID:** 空の CellStateMap を返すことを検証

### 既存テストの修正

- `cellStates` → `getCellStates(panelId)` に変更
- テスト用のパネルセットアップを追加（`panelsAtom` に初期データを設定）
