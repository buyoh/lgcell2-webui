# Phase 3: サブ回路のシミュレーション制限

## 概要

サブ回路は設計のみの定義であり、実体を伴わないためシミュレーションを実行できない。サブ回路パネルに対するシミュレーション生成をスキップし、UIに制限を表示する。

## 背景

- `useSimulation` は全パネルに対してシミュレータを生成する
- `resolveCircuitInput` はサブ回路に対して `{ wires, modules }` を返すが、generators や sub_circuits マップがないためシミュレーション結果は正しくない
- サブ回路の内部状態はメイン回路のモジュールインスタンス経由でのみ実行される（`local/spec/sub-circuit.md` の「階層的シミュレーション」参照）

## 設計

### useSimulation の変更

`src/web/hooks/useSimulation.ts`:

`start` 関数内でシミュレータ生成をパネルごとに行うループで、サブ回路パネルをスキップする。

```typescript
const start = useCallback(() => {
  if (intervalRef.current !== null) return;

  if (statusRef.current === 'stopped') {
    freeAllSimulators();

    const panels = store.get(panelsAtom);
    const project = store.get(projectAtom);
    const newSimulators = new Map<PanelId, ISimulator>();
    const newCellStatesMap = new Map<PanelId, CellStateMap>();
    for (const panel of panels) {
      // サブ回路パネルはシミュレーション対象外
      if (!panel.circuitRef.main) continue;

      const circuitInput = resolveCircuitInput(project, panel.circuitRef);
      const sim = factoryRef.current.create(circuitInput);
      if (!sim) continue;
      newSimulators.set(panel.id, sim);
      newCellStatesMap.set(panel.id, toCellStateMap(sim.getState()));
    }
    simulatorsRef.current = newSimulators;
    setCellStatesMap(newCellStatesMap);
    setCurrentTick(0);
  }
  // ... (以降は変更なし)
}, [store, freeAllSimulators]);
```

### ExecutionPanel のサブ回路表示

`src/web/components/ExecutionPanel.tsx`:

サブ回路タブがアクティブな場合、シミュレーション操作ボタンを無効化し、メッセージを表示する。

#### ExecutionPanelProps の拡張

```typescript
export interface ExecutionPanelProps {
  status: SimulationStatus;
  currentTick: number;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  isSubCircuit: boolean;  // 追加
}
```

#### UI の変更

`isSubCircuit === true` の場合:

```
┌─────────────────────────────────────┐
│ ⓘ サブ回路はシミュレーションできません │
│ [▶ Start] [⏸ Pause] [⏹ Reset]     │  ← 全て disabled
│ Tick: --                             │
└─────────────────────────────────────┘
```

- Start / Pause / Reset ボタンを `disabled` にする
- 注意メッセージを表示
- Tick 表示を `--` にする

実装:

```tsx
{isSubCircuit && (
  <span className="execution-panel__info">
    サブ回路はシミュレーションできません
  </span>
)}
<button disabled={isSubCircuit || status === 'running'} ...>Start</button>
```

ただし、シミュレーションが running 中にサブ回路タブに切り替えた場合、シミュレーション自体は停止しない（メイン回路のシミュレータは引き続き動作する）。「現在のタブがサブ回路」という表示上の制限のみ。

### CircuitContainer の変更

`isSubCircuit` を `ExecutionPanel` に渡す:

```tsx
<ExecutionPanel
  status={status}
  currentTick={currentTick}
  onStart={start}
  onPause={pause}
  onReset={reset}
  isSubCircuit={isSubCircuit}
/>
```

## テスト

### useSimulation.spec.tsx

- メイン回路パネルのみシミュレータが生成されること
- サブ回路パネルではシミュレータが生成されないこと（`getCellStates` が空の Map を返す）

### ExecutionPanel.spec.tsx

- `isSubCircuit=true` の場合、ボタンが disabled であること
- `isSubCircuit=true` の場合、メッセージが表示されること
- `isSubCircuit=false` の場合、通常通り操作可能であること

## 変更対象ファイル

| ファイル | 変更内容 |
|---|---|
| `src/web/hooks/useSimulation.ts` | サブ回路パネルのスキップ |
| `src/web/components/ExecutionPanel.tsx` | `isSubCircuit` prop 追加、disabled 表示 |
| `src/web/containers/CircuitContainer.tsx` | `isSubCircuit` の受け渡し |
