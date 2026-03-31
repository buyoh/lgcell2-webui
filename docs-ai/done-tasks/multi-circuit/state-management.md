# 状態管理設計

## 追加パッケージ

`focusAtom` の利用に必要：

```
npm install jotai-optics optics-ts
```

## 型定義の追加

`src/web/types/circuit.ts` に追加：

```typescript
/** パネル識別子 */
type PanelId = string;

/** パネルの全状態（回路データ + ビュー状態） */
interface PanelState {
  id: PanelId;
  title: string;
  circuitInput: WasmCircuitInput;
  viewportOffset: Pos;
  cellSize: number;
}
```

すべてのパネル固有状態を単一の構造体にまとめる。回路データとビュー状態を分離せず、`splitAtom` / `focusAtom` によってプロパティ単位の粒度で Atom を分割することで、パフォーマンスと再利用性を両立する。

## Atom 設計

### Atom 分割の全体像

```
panelsAtom (PanelState[])
    │
    ├── splitAtom ──→ panelAtomsAtom (PrimitiveAtom<PanelState>[])
    │                      │
    │                      ├── panelAtoms[0] ──→ focusAtom ──→ .circuitInput
    │                      │                                   .viewportOffset
    │                      │                                   .cellSize
    │                      ├── panelAtoms[1] ──→ focusAtom ──→ ...
    │                      └── ...
    │
    └── activePanelIdAtom
            │
            └── activePanelAtom (アクティブパネルの PrimitiveAtom<PanelState>)
                    │
                    ├── circuitInputAtom   ← focusAtom(activePanelAtom, 'circuitInput')
                    ├── viewportOffsetAtom ← focusAtom(activePanelAtom, 'viewportOffset')
                    └── cellSizeAtom       ← focusAtom(activePanelAtom, 'cellSize')
```

### パフォーマンス特性

`splitAtom` は配列の各要素に対して独立した `PrimitiveAtom` を生成する。要素の書き込み時、`panelsAtom` 全体は更新されるが、`splitAtom` は内部で各要素の参照等価性を比較し、変更のあった要素の Atom のみ購読者に通知する。

`focusAtom` はオブジェクトの特定プロパティに対する読み書き可能な Atom を生成する。プロパティ値の変化時のみ購読者に通知するため、たとえば `viewportOffset` の高頻度更新が `circuitInput` の購読者を再評価することはない。

したがって、すべての状態を `PanelState` に統合しても、`splitAtom` + `focusAtom` による分割で、別 Atom に分離した場合と同等の更新粒度が得られる。

### panelAtom.ts（新規）

パネルの管理を行う Atom 群と操作関数。

```typescript
// src/web/stores/panelAtom.ts

import { atom } from 'jotai';
import { splitAtom } from 'jotai/utils';
import { focusAtom } from 'jotai-optics';

/** すべてのパネル状態を保持 */
const panelsAtom = atom<PanelState[]>([createDefaultPanel()]);

/** panelsAtom を要素ごとの PrimitiveAtom に分割 */
const panelAtomsAtom = splitAtom(panelsAtom, (panel) => panel.id);

/** アクティブパネルの ID */
const activePanelIdAtom = atom<PanelId>(/* 初期パネルのID */);

/**
 * アクティブパネルの PrimitiveAtom（読み書き可能）
 *
 * splitAtom が生成した個別 Atom の中からアクティブパネルに対応するものを返す。
 * この Atom を介して focusAtom でプロパティ単位のアクセスが可能。
 */
const activePanelAtom = atom(
  (get) => {
    const panelAtoms = get(panelAtomsAtom);
    const panels = get(panelsAtom);
    const activeId = get(activePanelIdAtom);
    const idx = panels.findIndex(p => p.id === activeId);
    return panelAtoms[idx];
  }
);
```

**パネル操作の純粋関数：**

パネルの追加・削除・リネームはアプリケーション・ロジックであり、Atom setter から呼び出される純粋関数として実装する。`panelAtom.ts` 内に配置。

```typescript
/** 新しいパネルを作成し、パネル一覧に追加した結果を返す */
function createPanel(panels: PanelState[]): { panels: PanelState[]; newId: PanelId }

/** パネルを削除した結果を返す。最後の1つは削除不可（null を返す） */
function removePanel(panels: PanelState[], id: PanelId): PanelState[] | null

/** パネルのタイトルを変更 */
function renamePanel(panels: PanelState[], id: PanelId, title: string): PanelState[]
```

**パネル ID の生成：**

`crypto.randomUUID()` で一意な ID を生成する。テスト時はスタブ可能な引数に切り出すか、固定的な ID を使用してテストする。

**パネルタイトルの自動命名：**

`"Circuit 1"`, `"Circuit 2"`, ... のように連番で命名。既存パネルの最大番号 + 1 を使用する。

**デフォルトパネルの初期値：**

```typescript
function createDefaultPanel(): PanelState {
  return {
    id: crypto.randomUUID(),
    title: 'Circuit 1',
    circuitInput: defaultCircuit,
    viewportOffset: { x: 0, y: 0 },
    cellSize: 60,
  };
}
```

### circuitAtom.ts の変更

既存の `circuitInputAtom` と `circuitAtom` を、アクティブパネルの `focusAtom` に置き換える。**読み書きインターフェースは変更しない**。

```typescript
// 変更前
const circuitInputAtom = atom<WasmCircuitInput>(defaultCircuit);

// 変更後
/** アクティブパネルの回路入力（focusAtom による読み書き） */
const circuitInputAtom = atom(
  (get) => {
    const panelAtom = get(activePanelAtom);
    return get(panelAtom).circuitInput;
  },
  (get, set, update: WasmCircuitInput) => {
    const panelAtom = get(activePanelAtom);
    set(panelAtom, (prev) => ({ ...prev, circuitInput: update }));
  }
);

// circuitAtom は変更不要（circuitInputAtom を参照するため自動的にアクティブパネルに追従する）
```

注: `circuitInputAtom` の getter/setter は `activePanelAtom` が返す `PrimitiveAtom<PanelState>` に対して操作する。`splitAtom` が生成した個別 Atom への書き込みは、`panelsAtom` 内の該当要素のみを更新する。

### viewportAtom.ts の変更

ビューポート状態をアクティブパネルの `focusAtom` 経由でアクセスする。別 Atom への分離は不要。

```typescript
// src/web/stores/viewportAtom.ts

/** アクティブパネルのビューポートオフセット（読み書き可能） */
const viewportOffsetAtom = atom(
  (get) => {
    const panelAtom = get(activePanelAtom);
    return get(panelAtom).viewportOffset;
  },
  (get, set, update: Pos) => {
    const panelAtom = get(activePanelAtom);
    set(panelAtom, (prev) => ({ ...prev, viewportOffset: update }));
  }
);

/** アクティブパネルのセルサイズ（読み書き可能） */
const cellSizeAtom = atom(
  (get) => {
    const panelAtom = get(activePanelAtom);
    return get(panelAtom).cellSize;
  },
  (get, set, update: number) => {
    const panelAtom = get(activePanelAtom);
    set(panelAtom, (prev) => ({ ...prev, cellSize: update }));
  }
);
```

`syncViewportWithBoundsAtom` はアクティブパネルに対してのみ作用する。`viewportOffsetAtom` を介して書き込むため、自動的にアクティブパネルへの委譲が成立する。

### editorAtom.ts

**変更なし**。エディタモード（view / positive / negative / delete）はグローバルに共有する。マウス操作のモードは画面全体に適用されるため、パネルごとに分離する必要がない。

## splitAtom / focusAtom の活用箇所まとめ

| ユーティリティ | 用途 | 配置 |
| --- | --- | --- |
| `splitAtom` | `panelsAtom` を要素ごとの Atom に分割 | `panelAtom.ts` |
| `focusAtom`（将来） | Phase 2 でペインごとにパネル Atom のプロパティを分割表示する際に使用 | `layoutAtom.ts` 等 |
| 手動 focus パターン | `circuitInputAtom`, `viewportOffsetAtom`, `cellSizeAtom` — `activePanelAtom` 経由でプロパティ単位の読み書きを提供 | `circuitAtom.ts`, `viewportAtom.ts` |

Phase 1 では `circuitInputAtom` 等の既存インターフェース維持のため、`focusAtom` を直接使わず手動で getter/setter を定義する（`focusAtom` は静的な Atom に対して使うものであり、`activePanelAtom` のように動的に切り替わる Atom への適用は不適）。Phase 2 の画面分割で各ペインに固定のパネル Atom が割り当てられる際、`focusAtom` による直接的なプロパティ分割が活用できる。

## パネルライフサイクル

### パネル追加

1. `createPanel()` で新しい PanelState を生成（デフォルトの viewportOffset / cellSize 含む）
2. `panelsAtom` に追加（`splitAtom` が自動的に新しい要素の Atom を生成）
3. `activePanelIdAtom` を新パネルに切り替え
4. シミュレーション実行中であればリセット

### パネル削除

1. `panelsAtom` が1件のみの場合、削除を拒否
2. `panelsAtom` からパネルを除去（`splitAtom` が自動的に Atom を破棄）
3. 削除されたパネルがアクティブだった場合、隣接するパネルをアクティブに切り替え
4. シミュレーション実行中であればリセット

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

Phase 2 では、各 `PaneNode` に対応するパネルの `PrimitiveAtom<PanelState>` を `splitAtom` から取得し、`focusAtom` でプロパティ単位の Atom に分割してペインコンポーネントに渡す。これにより、各ペインが独立したビューポート状態を持ちつつ、同一のデータソース（`panelsAtom`）を共有できる。
