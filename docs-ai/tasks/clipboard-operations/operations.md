# CircuitOperations サービスモジュール設計

## 概要

回路編集に関連するすべての操作ロジックを `circuitOperations.ts` に集約する。既存の `circuitEditor.ts` をリネームし、新しい操作関数を追加する。

## モジュール構成

`src/web/services/circuitOperations.ts` にすべての操作関数を定義する。各関数は純粋関数として `WasmCircuitInput` を受け取り、新しい `WasmCircuitInput` を返す（変更がない場合は `null` を返す）。

### 既存関数（移行）

`circuitEditor.ts` から移行。シグネチャは変更しない。

```typescript
/** Wire を追加する。同一 src/dst/kind が既に存在する場合は null を返す。 */
export function addWire(
  circuitInput: WasmCircuitInput,
  src: Pos,
  dst: Pos,
  kind: 'positive' | 'negative'
): WasmCircuitInput | null;

/** Wire を削除する。対象の Wire が存在しない場合は null を返す。 */
export function removeWire(
  circuitInput: WasmCircuitInput,
  src: Pos,
  dst: Pos
): WasmCircuitInput | null;
```

### 新規関数

#### collectSelection

選択されたセルの集合から、選択対象のワイヤを抽出する。

```typescript
/** 選択セルの集合に基づき、両端点が選択セルであるワイヤを返す。 */
export function collectSelectedWires(
  circuitInput: WasmCircuitInput,
  selectedCells: Pos[]
): WasmWireInput[];
```

**ロジック:**

```
selectedCells → Set<"x,y">
circuitInput.wires をフィルタし、
  src AND dst の両方が selectedCells に含まれるワイヤのみ返す
```

#### collectRelatedWires

選択セルに関連するすべてのワイヤ（どちらかの端点が選択セル）を抽出する。

```typescript
/** 選択セルに関連する（どちらかの端点が選択セル）ワイヤを返す。 */
export function collectRelatedWires(
  circuitInput: WasmCircuitInput,
  selectedCells: Pos[]
): WasmWireInput[];
```

#### copySelection

選択されたセルとワイヤからクリップボードデータを生成する。座標は左上を原点 (0, 0) に正規化する。

```typescript
export interface ClipboardData {
  /** 正規化されたセル座標（左上が 0,0） */
  cells: Pos[];
  /** 正規化されたワイヤ（端点座標は cells に対応） */
  wires: { src: [number, number]; dst: [number, number]; kind: WireKind }[];
}

/** 選択セルとワイヤからクリップボードデータを生成する。 */
export function copySelection(
  circuitInput: WasmCircuitInput,
  selectedCells: Pos[]
): ClipboardData;
```

**ロジック:**

```
1. selectedCells から minX, minY を算出
2. cells = selectedCells.map(c => { x: c.x - minX, y: c.y - minY })
3. collectSelectedWires で対象ワイヤを取得
4. wires = 対象ワイヤのsrc/dstを minX, minY でオフセット
5. ClipboardData として返す
```

#### pasteSelection

クリップボードデータを指定座標に貼り付ける。

```typescript
export interface PasteResult {
  success: true;
  circuitInput: WasmCircuitInput;
} | {
  success: false;
  conflictingCells: Pos[];
}

/** クリップボードデータを targetPos を左上として貼り付ける。 */
export function pasteSelection(
  circuitInput: WasmCircuitInput,
  clipboard: ClipboardData,
  targetPos: Pos
): PasteResult;
```

**ロジック:**

```
1. clipboard.cells を targetPos でオフセット → pastedCells
2. 既存セル（wires の端点から収集）と pastedCells の重複を確認
3. 重複がある場合 → { success: false, conflictingCells }
4. 重複がない場合 → clipboard.wires を targetPos でオフセットして
   circuitInput.wires に追加 → { success: true, circuitInput }
```

#### deleteSelectedWires

選択されたワイヤ（両端点が選択セル）を削除する。

```typescript
/** 両端点が選択セルであるワイヤを削除する。
 *  削除する Wire が無い場合は null を返す。 */
export function deleteSelectedWires(
  circuitInput: WasmCircuitInput,
  selectedCells: Pos[]
): WasmCircuitInput | null;
```

**ロジック:**

```
selectedSet = Set<"x,y"> from selectedCells
filtered = circuitInput.wires.filter(w =>
  !(selectedSet.has(w.src) AND selectedSet.has(w.dst))
)
変更がなければ null, あれば新しい circuitInput
```

#### deleteRelatedWires

選択セルに関連するワイヤ（どちらかの端点が選択セル）を削除する。

```typescript
/** どちらかの端点が選択セルであるワイヤを削除する。
 *  削除する Wire が無い場合は null を返す。 */
export function deleteRelatedWires(
  circuitInput: WasmCircuitInput,
  selectedCells: Pos[]
): WasmCircuitInput | null;
```

**ロジック:**

```
selectedSet = Set<"x,y"> from selectedCells
filtered = circuitInput.wires.filter(w =>
  !(selectedSet.has(w.src) OR selectedSet.has(w.dst))
)
変更がなければ null, あれば新しい circuitInput
```

## useCellSelection の変更

`import` パスを `circuitEditor` から `circuitOperations` に変更する。ロジックの変更は不要（`addWire` / `removeWire` のシグネチャは同一）。

```typescript
// 変更前
import { addWire, removeWire } from '../services/circuitEditor';

// 変更後
import { addWire, removeWire } from '../services/circuitOperations';
```

## リネーム手順

1. `src/web/services/circuitEditor.ts` → `src/web/services/circuitOperations.ts` にリネーム
2. `circuitEditor.ts` を import しているファイルの import パスを更新:
   - `src/web/hooks/useCellSelection.ts`
3. テストファイルの import パスを更新:
   - `src/tests/web/circuitEditor.spec.ts` → ファイル名変更は任意、import のみ更新でも可
4. 新しい関数を `circuitOperations.ts` に追加

## テスト方針

`src/tests/web/circuitOperations.spec.ts` に以下のテストケースを追加:

### collectSelectedWires

- 両端点が選択セルのワイヤのみ返す
- 片方のみ選択の場合は含まない
- 選択セルがない場合は空配列

### collectRelatedWires

- どちらかの端点が選択セルのワイヤを返す
- 両端とも非選択の場合は含まない

### copySelection

- 座標が左上基準で正規化される
- 選択ワイヤのみがコピーされる
- 空の選択でも空の ClipboardData を返す

### pasteSelection

- 空の回路へのペースト → 成功
- 既存セルと重複しない位置へのペースト → 成功
- 既存セルと重複する位置へのペースト → 失敗、conflictingCells を返す

### deleteSelectedWires

- 両端点が選択のワイヤのみ削除
- 対象なしの場合 null を返す

### deleteRelatedWires

- 端点のどちらかが選択のワイヤを削除
- 対象なしの場合 null を返す

### 既存テスト

`addWire` / `removeWire` の既存テストは import パスのみ変更して保持する。
