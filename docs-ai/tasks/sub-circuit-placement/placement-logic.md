# 配置ロジック・データモデル拡張

## EditorMode の拡張

`circuit.ts` の `EditorMode` に `'place-sub'` を追加する。

```typescript
export type EditorMode = 'view' | 'positive' | 'negative' | 'delete' | 'place-sub';
```

## placementTargetAtom

`editorAtom.ts` に配置対象のサブ回路名を保持する atom を追加する。

```typescript
/** 配置モードで選択中のサブ回路名。null = 未選択 */
export const placementTargetAtom = atom<string | null>(null);
```

モードが `'place-sub'` 以外に変更された場合、`placementTargetAtom` は `null` にリセットする。この連動は `CircuitContainer` 側で処理する。

## circuitInputAtom の修正

現在、サブ回路の読み書きで `modules` フィールドが無視されている。

### 読み取り（現状）

```typescript
const sub = project.sub_circuits?.get(ref.id);
if (!sub) return { wires: [] };
return { wires: sub.wires };
```

### 読み取り（修正後）

```typescript
const sub = project.sub_circuits?.get(ref.id);
if (!sub) return { wires: [] };
return { wires: sub.wires, modules: sub.modules };
```

### 書き込み（現状）

```typescript
newSubs.set(ref.id, { ...existing, wires: newInput.wires });
```

### 書き込み（修正後）

```typescript
newSubs.set(ref.id, { ...existing, wires: newInput.wires, modules: newInput.modules });
```

## Circuit 型の拡張

描画用の `Circuit` にモジュール情報を追加する。

```typescript
/** モジュールの描画情報 */
export interface ModuleRect {
  subCircuit: string;
  inputPorts: Pos[];
  outputPorts: Pos[];
}

/** パース済み回路データ（描画用） */
export interface Circuit {
  cells: Pos[];
  wires: Wire[];
  bounds: GridBounds;
  modules: ModuleRect[];  // 追加
}
```

## parseCircuit の拡張

`circuitParser.ts` を変更して、`WasmCircuitInput.modules` からモジュールポートセルを抽出する。

### 変更内容

1. `modules` 配列をイテレートし、各モジュールの `input` / `output` 座標をセルとして `cellSet` に追加
2. `ModuleRect` 配列を構築して返す
3. bounds 計算にモジュールポートセルを含める

```typescript
export function parseCircuit(input: WasmCircuitInput): Circuit {
  const cellSet = new Set<string>();
  const wires: Wire[] = [];

  // ワイヤからセルを抽出（既存処理）
  for (const w of input.wires) { ... }

  // モジュールポートからセルを抽出（追加）
  const modules: ModuleRect[] = [];
  for (const m of input.modules ?? []) {
    const inputPorts: Pos[] = m.input.map(([x, y]) => ({ x, y }));
    const outputPorts: Pos[] = m.output.map(([x, y]) => ({ x, y }));
    for (const p of [...inputPorts, ...outputPorts]) {
      cellSet.add(posKey(p.x, p.y));
    }
    modules.push({
      subCircuit: m.sub_circuit ?? '',
      inputPorts,
      outputPorts,
    });
  }

  // cells, bounds の構築（既存処理）...

  return { cells, wires, bounds, modules };
}
```

## 配置バリデーション

`circuitOperations.ts` に `validateModulePlacement()` を追加する。

### 入力

| 引数 | 型 | 説明 |
|---|---|---|
| `circuitInput` | `WasmCircuitInput` | 現在の回路データ |
| `subCircuit` | `WasmSubCircuitInput` | 配置するサブ回路定義 |
| `topLeft` | `Pos` | クリック位置（配置左上） |

### 出力

`string | null` — `null` なら有効、`string` ならエラーメッセージ。

### バリデーションルール

1. **ポート数チェック**: `sub_input.length + sub_output.length === 0` → `"サブ回路にポートが定義されていません"`
2. **既存モジュールポートとの重複**: 配置先セルが既存の `modules[].input` / `modules[].output` と重複 → `"他のモジュールと重複しています"`
3. **出力ポートへの入力ワイヤ**: 配置先の出力ポートセルが既存ワイヤの `dst` になっている → `"出力ポートに入力ワイヤが接続されています"`

### 配置セル座標の計算

```typescript
function computeModulePorts(
  subCircuit: WasmSubCircuitInput,
  topLeft: Pos
): { input: [number, number][]; output: [number, number][] } {
  const input: [number, number][] = subCircuit.sub_input.map((_, i) => [
    topLeft.x, topLeft.y + i,
  ]);
  const output: [number, number][] = subCircuit.sub_output.map((_, i) => [
    topLeft.x + 1, topLeft.y + i,
  ]);
  return { input, output };
}
```

## モジュール追加関数

`circuitOperations.ts` に `addModule()` を追加する。

### シグネチャ

```typescript
function addModule(
  circuitInput: WasmCircuitInput,
  subCircuitName: string,
  subCircuit: WasmSubCircuitInput,
  topLeft: Pos
): WasmCircuitInput
```

### 処理

1. `computeModulePorts()` で入出力ポート座標を算出
2. `WasmModuleInput` を作成:
   ```typescript
   {
     type: 'sub',
     sub_circuit: subCircuitName,
     input: ports.input,
     output: ports.output,
   }
   ```
3. `circuitInput.modules` 配列に追加した新しい `WasmCircuitInput` を返す

## テスト

### circuitParser.test.ts

- モジュールを含む回路のパース: モジュールポートがセルとして含まれること
- モジュールポートの座標が `ModuleRect` に正しく格納されること
- bounds がモジュールポートを含むこと

### circuitOperations.test.ts

- `addModule`: 正常な配置でモジュールが追加されること
- `validateModulePlacement`: 既存モジュールとの重複検出
- `validateModulePlacement`: 出力ポートへの入力ワイヤ検出
- `validateModulePlacement`: ポートなしサブ回路のエラー
- `computeModulePorts`: 座標算出の正確性
