# テスト失敗修正: PanelState リファクタリングに伴うテスト未更新

## ステータス

**完了**

- [x] `useSimulation.spec.tsx` の `makePanel()` を `circuitRef` ベースに更新し、`projectAtom` セットアップを追加
- [x] `circuitAtom.spec.ts` の `activePanel.circuitInput` アサーションを `circuitInputAtom` 経由に修正
- [x] `useSimulation.spec.tsx` に Main/サブ回路参照の入力解決を検証するテストを追加
- [x] 全テスト（20スイート）が PASS することを確認

## 進捗

### 2026-04-13 実施内容

- `src/tests/web/useSimulation.spec.tsx`
  - 旧 `PanelState` 前提の `makePanel(id, title, circuitInput)` を削除し、`makePanel(id, circuitRef)` に統一
  - `setupStore` で `projectAtom` を設定するよう変更
  - マルチパネル系テストを `circuitRef` + `project.sub_circuits` 前提へ更新
  - `StubSimulatorFactory` の状態注入キーを参照同一性から構造同値へ変更（`withStates` が新規オブジェクト入力でも一致するように）
  - 追加テスト: `Main とサブ回路参照で入力解決が切り替わる`

- `src/tests/web/circuitAtom.spec.ts`
  - `activePanel.circuitInput` 参照を廃止し、`circuitInputAtom` 再取得で更新結果を検証

### テスト結果

- 対象テスト:
  - `npx jest src/tests/web/useSimulation.spec.tsx src/tests/web/circuitAtom.spec.ts --no-coverage --runInBand`
  - 結果: 2/2 スイート PASS
- 全体テスト:
  - `npx jest --no-coverage --runInBand`
  - 結果: 20/20 スイート PASS（176 tests passed）

### 備考

- 新規に失敗したテストは無し。したがって追加の失敗調査ドキュメントは未作成。

## 概要

### 問題

20 テストスイート中 2 件（計 13 テスト）が失敗している。

**失敗テストスイート:**

1. `src/tests/web/useSimulation.spec.tsx` — 12 テスト失敗
2. `src/tests/web/circuitAtom.spec.ts` — 1 テスト失敗

### 原因

`PanelState` 型が以下のようにリファクタリングされたが、テスト側が旧インターフェースのまま残っている。

#### 旧 PanelState（テストが前提とする構造）

```typescript
interface PanelState {
  id: PanelId;
  title: string;         // ← 削除済み
  circuitInput: WasmCircuitInput;  // ← 削除済み
  viewportOffset: Pos;
  cellSize: number;
}
```

#### 現 PanelState

```typescript
interface PanelState {
  id: PanelId;
  circuitRef: CircuitRef;  // ← 新規追加（Main/サブ回路を参照）
  viewportOffset: Pos;
  cellSize: number;
}
```

回路データは `PanelState.circuitInput` に直接保持する方式から、`PanelState.circuitRef` + `projectAtom` によって間接参照する方式に変更された。

### エラー詳細

#### useSimulation.spec.tsx（12件）

```
TypeError: Cannot read properties of undefined (reading 'main')
  at Object.start (src/web/hooks/useSimulation.ts:70:17)
```

テストの `makePanel()` ヘルパーが旧フィールド（`title`, `circuitInput`）でパネルを生成し、`circuitRef` を設定していない。`useSimulation.ts` の `start()` 内で `panel.circuitRef` が `undefined` となり、`ref.main` アクセスで TypeError が発生する。

#### circuitAtom.spec.ts（1件）

```
expect(received).toEqual(expected) // deep equality
Expected: {"wires": [...]}
Received: undefined
```

テスト `'アクティブパネルの circuitInput が更新される'` が `activePanel.circuitInput` を参照しているが、現在の `PanelState` に `circuitInput` フィールドは存在しない。回路データは `circuitInputAtom`（`projectAtom` + `activeCircuitRefAtom` からの派生 Atom）から取得する仕組みに変わっている。

### 影響範囲

テストコードのみ。プロダクションコードの修正は不要。

## 修正方針

### 1. `useSimulation.spec.tsx` の修正

#### `makePanel()` ヘルパーの更新

旧シグネチャ:
```typescript
function makePanel(id: string, title: string, circuitInput: WasmCircuitInput = sampleInput): PanelState {
  return { id, title, circuitInput, viewportOffset: { x: 0, y: 0 }, cellSize: 60 };
}
```

新シグネチャ:
```typescript
function makePanel(id: string, circuitRef: CircuitRef = MAIN_CIRCUIT_REF): PanelState {
  return { id, circuitRef, viewportOffset: { x: 0, y: 0 }, cellSize: 60 };
}
```

#### `setupStore()` の更新

`projectAtom` を適切にセットアップする。Main 回路のテストでは `projectAtom` にデフォルトの `sampleInput` を設定する。

```typescript
function setupStore(panels?: PanelState[], project?: WasmCircuitInput) {
  const store = createStore();
  if (panels) {
    store.set(panelsAtom, panels);
    store.set(activePanelIdAtom, panels[0].id);
  }
  if (project) {
    store.set(projectAtom, project);
  }
  return store;
}
```

#### テスト呼び出しの更新

- 単一パネルテスト: `makePanel('p1', 'Circuit 1')` → `makePanel('p1')`、`setupStore` に `sampleInput` を渡す
- マルチパネルテスト: 異なる `circuitInput` を持つパネルの検証は、サブ回路を `projectAtom` に登録し、パネルの `circuitRef` をそれぞれ `MAIN_CIRCUIT_REF` と `{ main: false, id: 'sub1' }` にする

#### マルチパネルテストのファクトリ検証の注意点

旧テストでは `factory.createdInputs[0]` が `input1` と参照一致（`toBe`）することを検証していたが、新方式では `projectAtom` から解決した値が渡されるため参照一致しない。`toEqual`（深い等価比較）に変更する。

### 2. `circuitAtom.spec.ts` の修正

テスト `'アクティブパネルの circuitInput が更新される'` のアサーションを変更:

旧:
```typescript
const activePanel = panels.find(p => p.id === activeId)!;
expect(activePanel.circuitInput).toEqual(newInput);
```

新:
```typescript
expect(store.get(circuitInputAtom)).toEqual(newInput);
```

`circuitInputAtom` への set が `projectAtom` に反映され、再度 `circuitInputAtom` を get すると更新後の値が返ることを検証する。
