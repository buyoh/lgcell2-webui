# 状態管理設計

## 現状の問題

現在の状態管理は「独立した複数回路の同時編集」を目的に設計されている。

```
panelsAtom: PanelState[]
  ├── Panel { id, title, circuitInput: WasmCircuitInput, viewportOffset, cellSize }
  ├── Panel { id, title, circuitInput: WasmCircuitInput, viewportOffset, cellSize }
  └── ...
```

各パネルが独自の `WasmCircuitInput` を保持し、互いに無関係。これをサブ回路モデルに置き換える。

## 新しいデータモデル

### 単一プロジェクトアーキテクチャ

プロジェクト全体を単一の `WasmCircuitInput` として管理する。Main 回路のデータはルートレベルに、サブ回路定義は `subs` マップに格納される。

```
projectAtom: WasmCircuitInput
  ├── wires: WasmWireInput[]           ← Main 回路のワイヤ
  ├── modules: WasmModuleInput[]       ← Main 回路に配置されたモジュール
  ├── generators: WasmGeneratorInput[] ← Main 回路のジェネレータ
  └── subs: Map<string, WasmSubCircuitInput>
       ├── "inverter": { wires, sub_input, sub_output, modules }
       ├── "nand": { wires, sub_input, sub_output, modules }
       └── ...
```

### 回路参照型 (`CircuitRef`)

Main 回路とサブ回路を文字列比較ではなく、判別共用体（discriminated union）で構造的に識別する。

```typescript
// src/web/types/circuit.ts に追加

/** Main 回路を指す参照 */
interface MainCircuitRef {
  main: true;
}

/** サブ回路を指す参照 */
interface SubCircuitRef {
  main: false;
  id: string;  // subs マップのキー名
}

/** 回路への参照。Main かサブ回路かを構造で識別する */
type CircuitRef = MainCircuitRef | SubCircuitRef;
```

**利点:**

- サブ回路の識別子に `"Main"` という文字列が使われても衝突しない
- `ref.main` の boolean チェックで型が絞り込まれる（TypeScript の型ガード）
- 予約名バリデーションが不要になる

**ユーティリティ関数:**

```typescript
/** CircuitRef の表示名を返す */
function circuitRefDisplayName(ref: CircuitRef): string {
  return ref.main ? 'Main' : ref.id;
}

/** 2 つの CircuitRef が同じ回路を指すか */
function circuitRefEquals(a: CircuitRef, b: CircuitRef): boolean {
  if (a.main && b.main) return true;
  if (!a.main && !b.main) return a.id === b.id;
  return false;
}

/** Main 回路の参照定数 */
const MAIN_CIRCUIT_REF: MainCircuitRef = { main: true };
```

### PanelState の変更

パネルは回路データを保持せず、プロジェクト内の回路への構造的参照を持つ。

```typescript
// 変更前
interface PanelState {
  id: PanelId;
  title: string;
  circuitInput: WasmCircuitInput;  // 各パネルが独立した回路データを保持
  viewportOffset: Pos;
  cellSize: number;
}

// 変更後
interface PanelState {
  id: PanelId;
  circuitRef: CircuitRef;  // 構造的に Main / サブ回路を識別
  viewportOffset: Pos;
  cellSize: number;
}
```

- `title` フィールドを削除。表示名は `circuitRefDisplayName(circuitRef)` で導出
- `circuitInput` フィールドを削除。回路データは `projectAtom` から派生

## Atom 設計

### 全体像

```
projectAtom (WasmCircuitInput) ← プロジェクト全体の真のソース
    │
    ├── circuitRefsAtom (派生: CircuitRef[])
    │   → [{main:true}, {main:false,id:"inverter"}, {main:false,id:"nand"}, ...]
    │
panelsAtom (PanelState[]) ← 開いているタブの状態（0個も許容）
    │
    ├── splitAtom → panelAtomsAtom
    │
    └── activePanelIdAtom (PanelId | null)
            │
            └── activeCircuitRefAtom (派生: CircuitRef | null)
                    │
                    ├── circuitInputAtom (派生: WasmCircuitInput から当該回路の wires を抽出)
                    │   読み取り: projectAtom から circuitRef に対応するワイヤ群を返す
                    │   書き込み: projectAtom の該当部分を更新
                    │   (タブが0個の場合は空の回路を返す)
                    │
                    ├── viewportOffsetAtom (focusAtom)
                    └── cellSizeAtom (focusAtom)
```

### projectAtom（新規）

プロジェクト全体の `WasmCircuitInput` を保持する。

```typescript
// src/web/stores/projectAtom.ts

/** プロジェクト全体のデータ（Main 回路 + サブ回路定義） */
export const projectAtom = atom<WasmCircuitInput>(defaultProject);

/** プロジェクト内の回路参照一覧（Main + サブ回路） */
export const circuitRefsAtom = atom<CircuitRef[]>((get) => {
  const project = get(projectAtom);
  const subRefs: CircuitRef[] = project.subs
    ? Array.from(project.subs.keys()).map((id) => ({ main: false, id }))
    : [];
  return [MAIN_CIRCUIT_REF, ...subRefs];
});
```

### circuitInputAtom の再設計

`circuitInputAtom` はアクティブパネルの `circuitName` に基づいて、`projectAtom` から適切な回路データを読み書きする。

```typescript
// src/web/stores/circuitAtom.ts

/** アクティブパネルの回路参照（タブが無い場合は null） */
export const activeCircuitRefAtom = atom<CircuitRef | null>((get) => {
  const panel = get(activePanelAtom);
  return panel ? get(panel).circuitRef : null;
});

/**
 * アクティブ回路の編集用データ。
 * 読み取り: circuitRef に対応するワイヤ群を WasmCircuitInput として返す。
 *           タブが0個（activeCircuitRef === null）の場合は空の回路を返す。
 * 書き込み: projectAtom の該当部分を更新する。
 */
export const circuitInputAtom = atom(
  (get): WasmCircuitInput => {
    const project = get(projectAtom);
    const ref = get(activeCircuitRefAtom);
    if (!ref) return { wires: [] };
    if (ref.main) {
      // Main 回路: ルートレベルの wires/modules を返す
      return { wires: project.wires, modules: project.modules, generators: project.generators };
    }
    // サブ回路: subs[ref.id] のデータを WasmCircuitInput として返す
    const sub = project.subs?.get(ref.id);
    if (!sub) return { wires: [] };
    return { wires: sub.wires };
  },
  (get, set, update: WasmCircuitInput | ((prev: WasmCircuitInput) => WasmCircuitInput)) => {
    const ref = get(activeCircuitRefAtom);
    if (!ref) return; // タブが無い場合は書き込み不可
    const project = get(projectAtom);
    const newInput = typeof update === 'function' ? update(get(circuitInputAtom)) : update;

    if (ref.main) {
      set(projectAtom, {
        ...project,
        wires: newInput.wires,
        modules: newInput.modules,
        generators: newInput.generators,
      });
    } else {
      const newSubs = new Map(project.subs ?? new Map());
      const existing = newSubs.get(ref.id);
      if (existing) {
        newSubs.set(ref.id, { ...existing, wires: newInput.wires });
      }
      set(projectAtom, { ...project, subs: newSubs });
    }
  }
);
```

**ポイント:**

- 既存のフック（`useCellSelection`, `useGridDrag` 等）が `circuitInputAtom` を読み書きしているため、このインターフェースを維持することで変更を最小限に抑える
- `ref.main` の boolean で型レベルの分岐が行われ、Main とサブ回路の判定に文字列比較を使わない
- タブが 0 個の場合は空の回路を返し、書き込みは無視する
- サブ回路編集時に `modules` や `generators` を扱う必要がある場合は、追加フィールドを含めて返す

## サブ回路の CRUD 操作

### projectAtom.ts に追加する操作関数

```typescript
/** サブ回路を追加する */
export function addSubCircuit(
  project: WasmCircuitInput,
  name: string
): WasmCircuitInput {
  const newSubs = new Map(project.subs ?? new Map());
  newSubs.set(name, { wires: [], sub_input: [], sub_output: [] });
  return { ...project, subs: newSubs };
}

/** サブ回路を削除する */
export function removeSubCircuit(
  project: WasmCircuitInput,
  name: string
): WasmCircuitInput {
  const newSubs = new Map(project.subs ?? new Map());
  newSubs.delete(name);
  return { ...project, subs: newSubs };
}

/** サブ回路識別子のバリデーション */
export function validateSubCircuitName(
  project: WasmCircuitInput,
  name: string
): string | null {
  if (name.trim() === '') return '識別子を入力してください';
  if (project.subs?.has(name)) return '同名のサブ回路が既に存在します';
  return null; // バリデーション成功
  // 注意: "Main" は予約名チェック不要。CircuitRef が構造的に
  // Main ({main:true}) とサブ回路 ({main:false, id:"Main"}) を区別するため
}
```

## panelAtom の変更

### 変更点

- `createPanel` → `openCircuitTab`: `CircuitRef` からタブを開く
- `removePanel` → `closeTab`: タブを閉じる（回路データは削除しない）
- タブが 0 個になることを許容（サブ回路は別途サイドバーで管理されるため）
- 自動命名（`Circuit N`）の廃止: 表示名は `circuitRefDisplayName()` で導出

```typescript
/** 回路参照を開くタブを作成する。既に開いている場合はそのパネルIDを返す */
export function openCircuitTab(
  panels: PanelState[],
  circuitRef: CircuitRef,
  idGenerator: () => string = () => crypto.randomUUID()
): { panels: PanelState[]; panelId: PanelId } {
  // 既に同じ回路のタブが開いていれば、そのIDを返す
  const existing = panels.find((p) => circuitRefEquals(p.circuitRef, circuitRef));
  if (existing) return { panels, panelId: existing.id };

  const newPanel: PanelState = {
    id: idGenerator(),
    circuitRef,
    viewportOffset: { x: 0, y: 0 },
    cellSize: 60,
  };
  return { panels: [...panels, newPanel], panelId: newPanel.id };
}

/** タブを閉じる。タブが0個になることも許容する */
export function closeTab(
  panels: PanelState[],
  id: PanelId
): PanelState[] | null {
  const panel = panels.find((p) => p.id === id);
  if (!panel) return null;
  return panels.filter((p) => p.id !== id);
}
```

### デフォルト初期状態

起動時は Main タブのみ開いた状態。

```typescript
export function createDefaultPanel(
  idGenerator: () => string = () => crypto.randomUUID()
): PanelState {
  return {
    id: idGenerator(),
    circuitRef: MAIN_CIRCUIT_REF,
    viewportOffset: { x: 0, y: 0 },
    cellSize: 60,
  };
}
```

## シミュレーションの変更

### 方針

現在は各パネルに対して独立した `ISimulator` インスタンスを作成しているが、新しいモデルでは:

- シミュレーション対象は projectAtom 全体（Main 回路 + すべてのサブ回路定義）
- `WasmSimulator` は単一インスタンスのみ作成
- 各パネルの `getCellStates` は、Main 回路の場合はルートのセルを返す
- サブ回路パネルでは、セル状態の表示は行わない（サブ回路の内部状態は親回路の `getState()` / `getCell()` には含まれないため）

```typescript
// useSimulation の変更イメージ
// 変更前: パネルごとに WasmSimulator を作成
// 変更後: projectAtom 全体で 1 つの WasmSimulator を作成
const simulator = factory.create(project); // project = projectAtom の値
```

### サブ回路パネルでのシミュレーション表示

サブ回路の内部状態は `getState()` に含まれないため、サブ回路パネルではシミュレーション中もセル状態の色分け表示は行わない。将来的にサブ回路のデバッグ表示を追加する場合は、別途検討する。
