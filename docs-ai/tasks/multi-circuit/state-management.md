# 状態管理設計

## 型定義の追加

`src/web/types/circuit.ts` に追加：

```typescript
/** パネル識別子 */
type PanelId = string;

/** パネルのメタデータと回路データ */
interface PanelData {
  id: PanelId;
  title: string;
  circuitInput: WasmCircuitInput;
}
```

## Atom 設計

### panelAtom.ts（新規）

パネルの管理を行う Atom 群と操作関数。

```typescript
// src/web/stores/panelAtom.ts

import { atom } from 'jotai';

/** すべてのパネルデータを保持 */
const panelsAtom = atom<PanelData[]>([createDefaultPanel()]);

/** アクティブパネルの ID */
const activePanelIdAtom = atom<PanelId>(/* 初期パネルのID */);

/** アクティブパネルのデータ（読み取り専用） */
const activePanelAtom = atom<PanelData>((get) => {
  const panels = get(panelsAtom);
  const activeId = get(activePanelIdAtom);
  return panels.find(p => p.id === activeId)!;
});
```

**パネル操作の純粋関数：**

パネルの追加・削除・リネームはアプリケーション・ロジックであり、Atom setter から呼び出される純粋関数として実装する。`panelAtom.ts` 内に配置。

```typescript
/** 新しいパネルを作成し、パネル一覧に追加した結果を返す */
function createPanel(panels: PanelData[]): { panels: PanelData[]; newId: PanelId }

/** パネルを削除した結果を返す。最後の1つは削除不可（null を返す） */
function removePanel(panels: PanelData[], id: PanelId): PanelData[] | null

/** パネルのタイトルを変更 */
function renamePanel(panels: PanelData[], id: PanelId, title: string): PanelData[]
```

**パネル ID の生成：**

`crypto.randomUUID()` で一意な ID を生成する。テスト時はスタブ可能な引数に切り出すか、固定的な ID を使用してテストする。

**パネルタイトルの自動命名：**

`"Circuit 1"`, `"Circuit 2"`, ... のように連番で命名。既存パネルの最大番号 + 1 を使用する。

### circuitAtom.ts の変更

既存の `circuitInputAtom` と `circuitAtom` を、アクティブパネルの回路データへの委譲に変更する。**読み書きインターフェースは変更しない**。

```typescript
// 変更前
const circuitInputAtom = atom<WasmCircuitInput>(defaultCircuit);

// 変更後
/** アクティブパネルの回路入力（読み書き可能） */
const circuitInputAtom = atom(
  (get) => get(activePanelAtom).circuitInput,
  (get, set, update: WasmCircuitInput) => {
    const activeId = get(activePanelIdAtom);
    set(panelsAtom, (prev) =>
      prev.map(p => p.id === activeId ? { ...p, circuitInput: update } : p)
    );
  }
);

// circuitAtom は変更不要（circuitInputAtom を参照するため自動的にアクティブパネルに追従する）
```

### viewportAtom.ts の変更

ビューポート状態（オフセット・セルサイズ）をパネルごとに分離する。

**設計判断:** `PanelData` 内に viewportOffset / cellSize を含めず、別の Atom（`Record<PanelId, T>` 型）で管理する。

理由：
- `viewportOffsetAtom` はドラッグ中に高頻度で更新される
- `panelsAtom` に含めると、ビューポート更新のたびに `panelsAtom` 全体が更新され、`circuitInputAtom` など無関係な派生 Atom の getter も再実行される
- 分離することで、ビューポート更新は `viewportOffsetsAtom` の購読者のみ再評価される

```typescript
// src/web/stores/viewportAtom.ts

/** パネルごとのビューポートオフセット */
const viewportOffsetsAtom = atom<Record<PanelId, Pos>>({});

/** アクティブパネルのビューポートオフセット（読み書き可能） */
const viewportOffsetAtom = atom(
  (get) => {
    const activeId = get(activePanelIdAtom);
    return get(viewportOffsetsAtom)[activeId] ?? { x: 0, y: 0 };
  },
  (get, set, update: Pos) => {
    const activeId = get(activePanelIdAtom);
    set(viewportOffsetsAtom, (prev) => ({ ...prev, [activeId]: update }));
  }
);

/** パネルごとのセルサイズ */
const cellSizesAtom = atom<Record<PanelId, number>>({});

/** アクティブパネルのセルサイズ（読み書き可能） */
const cellSizeAtom = atom(
  (get) => {
    const activeId = get(activePanelIdAtom);
    return get(cellSizesAtom)[activeId] ?? 60;
  },
  (get, set, update: number) => {
    const activeId = get(activePanelIdAtom);
    set(cellSizesAtom, (prev) => ({ ...prev, [activeId]: update }));
  }
);
```

`syncViewportWithBoundsAtom` はアクティブパネルに対してのみ作用する。`viewportOffsetAtom` を介して書き込むため、自動的にアクティブパネルへの委譲が成立する。

### editorAtom.ts

**変更なし**。エディタモード（view / positive / negative / delete）はグローバルに共有する。マウス操作のモードは画面全体に適用されるため、パネルごとに分離する必要がない。

## パネルライフサイクル

### パネル追加

1. `createPanel()` で新しい PanelData を生成
2. `panelsAtom` に追加
3. `activePanelIdAtom` を新パネルに切り替え
4. ビューポート/セルサイズは `viewportOffsetsAtom` / `cellSizesAtom` にエントリがない場合デフォルト値が使用されるため、初期化不要
5. シミュレーション実行中であればリセット

### パネル削除

1. `panelsAtom` が1件のみの場合、削除を拒否
2. `panelsAtom` からパネルを除去
3. 削除されたパネルがアクティブだった場合、隣接するパネルをアクティブに切り替え
4. `viewportOffsetsAtom` / `cellSizesAtom` から該当パネルのエントリを削除（クリーンアップ）
5. シミュレーション実行中であればリセット

### パネル切り替え

`activePanelIdAtom` を更新するだけで、`circuitInputAtom`, `viewportOffsetAtom`, `cellSizeAtom` が自動的に新しいパネルのデータに切り替わる。

## 既存フックへの影響

| フック | 影響 | 理由 |
| --- | --- | --- |
| `useGridDrag` | 変更なし | `viewportOffsetAtom` の読み書きインターフェース不変 |
| `useGridZoom` | 変更なし | `cellSizeAtom` / `viewportOffsetAtom` のインターフェース不変 |
| `useCellSelection` | 変更なし | `circuitInputAtom` / `editorModeAtom` のインターフェース不変 |
| `useSimulation` | 要変更 | 全パネルの回路を取得して同時シミュレートする必要あり |

## Phase 2: レイアウト状態

画面分割で使用するレイアウトツリー。Phase 1 完了後に実装。

```typescript
// src/web/stores/layoutAtom.ts

type SplitDirection = 'horizontal' | 'vertical';

interface SplitNode {
  type: 'split';
  direction: SplitDirection;
  ratio: number; // 0.0〜1.0, 分割位置
  first: LayoutNode;
  second: LayoutNode;
}

interface PaneNode {
  type: 'pane';
  panelId: PanelId;
}

type LayoutNode = SplitNode | PaneNode;

/** レイアウトツリー（初期状態: アクティブパネルの単一ペイン） */
const layoutAtom = atom<LayoutNode>({
  type: 'pane',
  panelId: defaultPanelId,
});
```

Phase 2 では、各 `PaneNode` が独立したパネル（回路）を表示する。ペインごとにビューポート状態が独立する必要があるため、PaneNode に viewportOffset / cellSize を持たせるか、ペイン ID をキーにした Atom に拡張する。この設計は Phase 2 着手時に詳細化する。
