# Phase 4: サブ回路モジュール配置の修正・統合

## 概要

`place-sub` エディタモードとモジュール配置ロジックは既に実装済み（done-tasks/sub-circuit-placement）だが、Phase 1 でポート数が定義されるようになることで初めて実用的に動作する。本フェーズでは既存実装の不備を修正し、正しく動作するよう統合する。

## 背景

### 既存実装（done-tasks/sub-circuit-placement で完了済み）

- `EditorMode` に `'place-sub'` が存在
- Toolbar に Place モードボタンとサブ回路セレクタ（`<select>`）が存在
- `computeModulePorts()` / `validateModulePlacement()` / `addModule()` が `circuitOperations.ts` に存在
- `useCellSelection` が `place-sub` モードでの `onPlaceModule` コールバックに対応
- GridView がモジュール境界とポートセルを描画

### 修正が必要な点

1. **占有領域の不備**: `computeModulePorts` はポートセルのみを生成する。入力数 ≠ 出力数の場合、2×max(入力数, 出力数) の矩形全体をカバーしない。少ない側の列の下部セルが占有チェックから漏れる
2. **自己参照の未チェック**: サブ回路 X の編集中にサブ回路 X 自身をモジュールとして配置できてしまう
3. **循環依存の未チェック**: サブ回路 A がサブ回路 B を使用中に、B の内部に A を配置すると循環参照が発生する

## 設計

### 1. 占有領域の修正

サブ回路は幅 2、高さ `max(入力端子の個数, 出力端子の個数)` の部品とみなす。

`computeModulePorts` の戻り値に、占有矩形全体のセル集合を追加する:

```typescript
/** サブ回路のポート定義から配置セル座標を算出する */
export function computeModulePorts(
  subCircuit: WasmSubCircuitInput,
  topLeft: Pos
): {
  input: [number, number][];
  output: [number, number][];
  occupiedCells: [number, number][];
} {
  const inputCount = subCircuit.sub_input.length;
  const outputCount = subCircuit.sub_output.length;
  const height = Math.max(inputCount, outputCount);

  const input: [number, number][] = subCircuit.sub_input.map((_, i) => [
    topLeft.x,
    topLeft.y + i,
  ]);
  const output: [number, number][] = subCircuit.sub_output.map((_, i) => [
    topLeft.x + 1,
    topLeft.y + i,
  ]);

  // 2 × max(inputCount, outputCount) の全セル
  const occupiedCells: [number, number][] = [];
  for (let dy = 0; dy < height; dy++) {
    occupiedCells.push([topLeft.x, topLeft.y + dy]);
    occupiedCells.push([topLeft.x + 1, topLeft.y + dy]);
  }

  return { input, output, occupiedCells };
}
```

### 2. validateModulePlacement の修正

占有領域全体で重複チェックを行うよう変更:

```typescript
export function validateModulePlacement(
  circuitInput: WasmCircuitInput,
  subCircuit: WasmSubCircuitInput,
  subCircuitName: string,
  topLeft: Pos,
  currentCircuitRef: CircuitRef
): string | null {
  if (subCircuit.sub_input.length + subCircuit.sub_output.length === 0) {
    return 'サブ回路にポートが定義されていません';
  }

  // 自己参照チェック
  if (!currentCircuitRef.main && currentCircuitRef.id === subCircuitName) {
    return '自身を配置することはできません';
  }

  const ports = computeModulePorts(subCircuit, topLeft);

  // 占有領域全体で既存モジュールとの重複チェック
  const allNewCells = new Set(
    ports.occupiedCells.map(([x, y]) => posKey(x, y))
  );
  for (const m of circuitInput.modules ?? []) {
    for (const p of [...m.input, ...m.output]) {
      if (allNewCells.has(posKey(p[0], p[1]))) {
        return '他のモジュールと重複しています';
      }
    }
  }

  // 既存ワイヤの端点が占有領域内にないかチェック
  for (const w of circuitInput.wires) {
    if (allNewCells.has(posKey(w.src[0], w.src[1])) ||
        allNewCells.has(posKey(w.dst[0], w.dst[1]))) {
      return '既存のワイヤと重複しています';
    }
  }

  // 出力ポートへの入力ワイヤチェック
  const outputPortSet = new Set(ports.output.map(([x, y]) => posKey(x, y)));
  for (const w of circuitInput.wires) {
    if (outputPortSet.has(posKey(w.dst[0], w.dst[1]))) {
      return '出力ポートに入力ワイヤが接続されています';
    }
  }

  return null;
}
```

### 3. 循環依存チェック

サブ回路 A の中にサブ回路 B を配置する際、B が（直接的・間接的に）A を参照していないことを検証する。

`projectAtom.ts` にユーティリティ関数を追加:

```typescript
/**
 * サブ回路の依存関係グラフにおいて、from → to の経路が存在するか。
 * 存在する場合、to の中に from を配置すると循環参照になる。
 */
export function hasCircularDependency(
  project: WasmCircuitInput,
  from: string,
  to: string
): boolean {
  const subs = project.sub_circuits;
  if (!subs) return false;

  const visited = new Set<string>();
  const queue = [to];
  while (queue.length > 0) {
    const current = queue.pop()!;
    if (current === from) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const sub = subs.get(current);
    if (!sub || !sub.modules) continue;
    for (const m of sub.modules) {
      queue.push(m.sub_circuit);
    }
  }
  return false;
}
```

`validateModulePlacement` に循環依存チェックを追加:

```typescript
// 循環依存チェック（サブ回路内に配置する場合）
if (!currentCircuitRef.main) {
  if (hasCircularDependency(project, currentCircuitRef.id, subCircuitName)) {
    return '循環参照が発生します';
  }
}
```

**注意**: このチェックには `project` 全体の参照が必要になる。`validateModulePlacement` のシグネチャに `project: WasmCircuitInput` を追加するか、循環チェックを呼び出し元（`CircuitContainer`）で行う。

#### 方針: 呼び出し元で循環チェック

`validateModulePlacement` のシグネチャ変更を最小限にするため、循環依存チェックは `CircuitContainer` の `handlePlaceModule` 内で行う:

```typescript
const handlePlaceModule = useCallback(
  (pos: Pos) => {
    if (!placementTarget || !activeCircuitRef) return;
    const subDef = project.sub_circuits?.get(placementTarget);
    if (!subDef) return;

    // 自己参照チェック
    if (!activeCircuitRef.main && activeCircuitRef.id === placementTarget) {
      setErrorMessage('自身を配置することはできません');
      return;
    }

    // 循環依存チェック
    if (!activeCircuitRef.main &&
        hasCircularDependency(project, activeCircuitRef.id, placementTarget)) {
      setErrorMessage('循環参照が発生します');
      return;
    }

    const error = validateModulePlacement(circuitInput, subDef, pos);
    if (error !== null) {
      setErrorMessage(error);
      return;
    }

    const updated = addModule(circuitInput, placementTarget, subDef, pos);
    setCircuitInput(updated);
  },
  [placementTarget, activeCircuitRef, project, circuitInput, setCircuitInput]
);
```

### 4. place-sub モードでの自回路フィルタリング

Toolbar のサブ回路セレクタに自分自身を表示しないようにする。

`CircuitContainer` で `subCircuitNames` のフィルタリング:

```typescript
// 配置対象のサブ回路名一覧（自身を除外）
const placeableSubCircuitNames = useMemo(() => {
  const names = project.sub_circuits
    ? Array.from(project.sub_circuits.keys())
    : [];
  if (!activeCircuitRef || activeCircuitRef.main) return names;
  // 自身と循環参照になるサブ回路を除外
  return names.filter((name) => {
    if (name === activeCircuitRef.id) return false;
    return !hasCircularDependency(project, activeCircuitRef.id, name);
  });
}, [project, activeCircuitRef]);
```

Toolbar の `subCircuitNames` prop に `placeableSubCircuitNames` を渡す。

### 5. モジュール配置の視覚的プレビュー（任意）

配置前にマウスカーソル位置でのプレビュー表示は現在未実装。本フェーズでは対象外とし、将来の改善課題とする。

## テスト

### circuitOperations.spec.ts

- `computeModulePorts` の `occupiedCells` が 2×max(in, out) の全セルを返すこと
  - inputCount=2, outputCount=3 → occupiedCells.length === 6
  - inputCount=3, outputCount=1 → occupiedCells.length === 6
- `validateModulePlacement`: 占有領域内の既存ワイヤとの重複検出

### projectAtom.spec.ts

- `hasCircularDependency`: A→B→C の依存で from=C, to=A → true
- `hasCircularDependency`: 独立したサブ回路間 → false
- `hasCircularDependency`: 自己参照 from=A, to=A → false（直接は modules で検出）

### CircuitContainer 統合テスト

- 自己参照配置でエラーメッセージが表示されること
- 循環参照配置でエラーメッセージが表示されること
- 配置対象セレクタに自回路が含まれないこと

## 変更対象ファイル

| ファイル | 変更内容 |
|---|---|
| `src/web/services/circuitOperations.ts` | `computeModulePorts` に `occupiedCells` 追加、`validateModulePlacement` の重複チェックを占有領域全体に拡張 |
| `src/web/stores/projectAtom.ts` | `hasCircularDependency` 関数追加 |
| `src/web/containers/CircuitContainer.tsx` | 自己参照・循環依存チェック追加、`placeableSubCircuitNames` フィルタリング |
| `src/tests/web/circuitOperations.spec.ts` | `occupiedCells` テスト追加 |
| `src/tests/web/projectAtom.spec.ts` | `hasCircularDependency` テスト追加 |
