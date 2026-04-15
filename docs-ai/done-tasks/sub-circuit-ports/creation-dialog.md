# Phase 1: CreateSubCircuitDialog のポート数指定

## 概要

サブ回路新規作成ダイアログに入力ポート数と出力ポート数の入力フィールドを追加し、作成時に初期端子座標を自動生成する。

## 設計

### CreateSubCircuitDialogProps の拡張

現在の `onSubmit` は `(name: string)` だが、ポート数を受け取れるよう拡張する。

```typescript
// 変更前
onSubmit: (name: string) => void;

// 変更後
onSubmit: (name: string, inputCount: number, outputCount: number) => void;
```

### ダイアログ UI

```
┌──────────────────────────────────┐
│ サブ回路の作成                    │
│                                  │
│ 識別子: [__________________]     │
│ 入力ポート数: [1 ▲▼]            │
│ 出力ポート数: [1 ▲▼]            │
│                                  │
│ [エラーメッセージ]                │
│                                  │
│           [キャンセル] [作成]     │
└──────────────────────────────────┘
```

- 入力ポート数: `type="number"`, `min=0`, `max=16`, 初期値 `1`
- 出力ポート数: `type="number"`, `min=0`, `max=16`, 初期値 `1`
- バリデーション: 入力ポート数 + 出力ポート数 > 0（少なくとも1つのポートが必要）

### バリデーション

`handleSubmit` での追加チェック:

```typescript
if (inputCount + outputCount === 0) {
  setError('少なくとも1つのポートが必要です');
  return;
}
if (inputCount < 0 || outputCount < 0) {
  setError('ポート数は0以上にしてください');
  return;
}
```

### addSubCircuit の変更

`src/web/stores/projectAtom.ts`:

```typescript
// 変更前
export function addSubCircuit(
  project: WasmCircuitInput,
  name: string
): WasmCircuitInput {
  const newSubs = new Map(project.sub_circuits ?? new Map());
  newSubs.set(name, { wires: [], sub_input: [], sub_output: [] });
  return { ...project, sub_circuits: newSubs };
}

// 変更後
export function addSubCircuit(
  project: WasmCircuitInput,
  name: string,
  inputCount: number,
  outputCount: number
): WasmCircuitInput {
  const newSubs = new Map(project.sub_circuits ?? new Map());
  newSubs.set(name, {
    wires: [],
    sub_input: generatePortCoords(0, inputCount),
    sub_output: generatePortCoords(inputCount + 1, outputCount),
  });
  return { ...project, sub_circuits: newSubs };
}
```

### 初期端子座標の自動生成

`generatePortCoords` 関数をエクスポートする（`projectAtom.ts` 内に定義）。

```typescript
/**
 * ポート座標を生成する。x 座標を固定し、y = 0 から連続する座標列を返す。
 * ポート列制約（同一 x、連続 y）を満たす。
 */
export function generatePortCoords(
  x: number,
  count: number
): [number, number][] {
  return Array.from({ length: count }, (_, i) => [x, i]);
}
```

初期配置の座標:
- 入力ポート: `x = 0`, `y = 0, 1, ..., inputCount - 1`
- 出力ポート: `x = inputCount + 1`, `y = 0, 1, ..., outputCount - 1`
  - 入力ポート列と出力ポート列の間に 1 セル分のスペースを空ける
  - これにより出力列 > 入力列の制約を自動で満たす

例: inputCount=2, outputCount=3 の場合

```
(0,0) [IN]    (3,0) [OUT]
(0,1) [IN]    (3,1) [OUT]
              (3,2) [OUT]
```

### CircuitContainer の変更

`handleAddSubCircuit` コールバックの引数拡張:

```typescript
// 変更前
const handleAddSubCircuit = useCallback(
  (name: string) => {
    setProject(addSubCircuit(project, name));
    ...
  }, ...
);

// 変更後
const handleAddSubCircuit = useCallback(
  (name: string, inputCount: number, outputCount: number) => {
    setProject(addSubCircuit(project, name, inputCount, outputCount));
    ...
  }, ...
);
```

## テスト

### projectAtom.spec.ts

- `generatePortCoords` の単体テスト
  - count=0 → 空配列
  - count=3, x=0 → `[[0,0], [0,1], [0,2]]`
- `addSubCircuit` がポート数引数に対応していることのテスト
  - inputCount=2, outputCount=1 で作成 → `sub_input.length === 2`, `sub_output.length === 1`
  - ポート列制約（同一 x、連続 y、出力 x > 入力 x）を満たすことのアサーション

### CreateSubCircuitDialog.spec.tsx

- ポート数入力フィールドが描画されること
- ポート数バリデーション（inputCount + outputCount === 0 でエラー表示）
- 正常サブミットで `onSubmit(name, inputCount, outputCount)` が呼ばれること

## 変更対象ファイル

| ファイル | 変更内容 |
|---|---|
| `src/web/stores/projectAtom.ts` | `addSubCircuit` シグネチャ変更、`generatePortCoords` 追加 |
| `src/web/components/CreateSubCircuitDialog.tsx` | ポート数入力フィールド追加 |
| `src/web/containers/CircuitContainer.tsx` | `handleAddSubCircuit` の引数拡張 |
| `src/tests/web/projectAtom.spec.ts` | テスト追加 |
| `src/tests/web/CreateSubCircuitDialog.spec.tsx` | テスト追加 |
