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

### PanelState の変更

パネルは回路データを保持せず、プロジェクト内の回路への参照（名前）を持つ。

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
  circuitName: string;  // "Main" または subs のキー名
  viewportOffset: Pos;
  cellSize: number;
}
```

- `title` フィールドを削除。表示名は `circuitName` をそのまま使用する
- `circuitInput` フィールドを削除。回路データは `projectAtom` から派生

### 定数

```typescript
/** Main 回路の識別子名 */
const MAIN_CIRCUIT_NAME = 'Main';
```

## Atom 設計

### 全体像

```
projectAtom (WasmCircuitInput) ← プロジェクト全体の真のソース
    │
    ├── circuitNamesAtom (派生: string[])
    │   → ["Main", "inverter", "nand", ...]
    │
panelsAtom (PanelState[]) ← 開いているタブの状態
    │
    ├── splitAtom → panelAtomsAtom
    │
    └── activePanelIdAtom
            │
            └── activeCircuitNameAtom (派生: string)
                    │
                    ├── circuitInputAtom (派生: WasmCircuitInput から当該回路の wires を抽出)
                    │   読み取り: projectAtom から circuitName に対応するワイヤ群を返す
                    │   書き込み: projectAtom の該当部分を更新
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

/** プロジェクト内の回路名一覧（Main + サブ回路キー） */
export const circuitNamesAtom = atom<string[]>((get) => {
  const project = get(projectAtom);
  const subNames = project.subs ? Array.from(project.subs.keys()) : [];
  return [MAIN_CIRCUIT_NAME, ...subNames];
});
```

### circuitInputAtom の再設計

`circuitInputAtom` はアクティブパネルの `circuitName` に基づいて、`projectAtom` から適切な回路データを読み書きする。

```typescript
// src/web/stores/circuitAtom.ts

/** アクティブパネルの回路名 */
export const activeCircuitNameAtom = atom<string>((get) => {
  const panel = get(activePanelAtom);
  return panel ? get(panel).circuitName : MAIN_CIRCUIT_NAME;
});

/**
 * アクティブ回路の編集用データ。
 * 読み取り: circuitName に対応するワイヤ群を WasmCircuitInput として返す。
 * 書き込み: projectAtom の該当部分を更新する。
 */
export const circuitInputAtom = atom(
  (get): WasmCircuitInput => {
    const project = get(projectAtom);
    const name = get(activeCircuitNameAtom);
    if (name === MAIN_CIRCUIT_NAME) {
      // Main 回路: ルートレベルの wires/modules を返す
      return { wires: project.wires, modules: project.modules, generators: project.generators };
    }
    // サブ回路: subs[name] のデータを WasmCircuitInput として返す
    const sub = project.subs?.get(name);
    if (!sub) return { wires: [] };
    return { wires: sub.wires };
  },
  (get, set, update: WasmCircuitInput | ((prev: WasmCircuitInput) => WasmCircuitInput)) => {
    const name = get(activeCircuitNameAtom);
    const project = get(projectAtom);
    const newInput = typeof update === 'function' ? update(get(circuitInputAtom)) : update;

    if (name === MAIN_CIRCUIT_NAME) {
      set(projectAtom, {
        ...project,
        wires: newInput.wires,
        modules: newInput.modules,
        generators: newInput.generators,
      });
    } else {
      const newSubs = new Map(project.subs ?? new Map());
      const existing = newSubs.get(name);
      if (existing) {
        newSubs.set(name, { ...existing, wires: newInput.wires });
      }
      set(projectAtom, { ...project, subs: newSubs });
    }
  }
);
```

**ポイント:**

- 既存のフック（`useCellSelection`, `useGridDrag` 等）が `circuitInputAtom` を読み書きしているため、このインターフェースを維持することで変更を最小限に抑える
- Main 回路の場合はルートレベルのデータを、サブ回路の場合は `subs[name]` のデータを返す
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

/** サブ回路名のバリデーション */
export function validateSubCircuitName(
  project: WasmCircuitInput,
  name: string
): string | null {
  if (name.trim() === '') return '識別子を入力してください';
  if (name === MAIN_CIRCUIT_NAME) return '"Main" は予約名です';
  if (project.subs?.has(name)) return '同名のサブ回路が既に存在します';
  return null; // バリデーション成功
}
```

## panelAtom の変更

### 変更点

- `createPanel` → `openCircuitTab`: 回路名からタブを開く
- `removePanel` → `closeTab`: タブを閉じる（回路データは削除しない）
- Main パネルの保護: `closeTab` で Main タブを閉じられないようにする
- 自動命名（`Circuit N`）の廃止: 回路名はサブ回路の識別子がそのまま使われる

```typescript
/** 回路名を開くタブを作成する。既に開いている場合はそのパネルIDを返す */
export function openCircuitTab(
  panels: PanelState[],
  circuitName: string,
  idGenerator: () => string = () => crypto.randomUUID()
): { panels: PanelState[]; panelId: PanelId } {
  // 既に同じ回路名のタブが開いていれば、そのIDを返す
  const existing = panels.find((p) => p.circuitName === circuitName);
  if (existing) return { panels, panelId: existing.id };

  const newPanel: PanelState = {
    id: idGenerator(),
    circuitName,
    viewportOffset: { x: 0, y: 0 },
    cellSize: 60,
  };
  return { panels: [...panels, newPanel], panelId: newPanel.id };
}

/** タブを閉じる。Main タブは閉じられない。最後のタブも閉じられない */
export function closeTab(
  panels: PanelState[],
  id: PanelId
): PanelState[] | null {
  const panel = panels.find((p) => p.id === id);
  if (!panel) return null;
  if (panel.circuitName === MAIN_CIRCUIT_NAME) return null;
  if (panels.length <= 1) return null;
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
    circuitName: MAIN_CIRCUIT_NAME,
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
