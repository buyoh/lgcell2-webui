# UI コンポーネント設計

## Phase 1: タブ UI

### TabBar コンポーネント（新規）

タブの一覧表示、切り替え、追加、削除を行うコンポーネント。

```
[Circuit 1 ×] [Circuit 2 ×] [Circuit 3 ×] [+]
```

**ファイル:** `src/web/components/TabBar.tsx`

**Props:**

```typescript
interface TabBarProps {
  panels: PanelState[];
  activePanelId: PanelId;
  onTabSelect: (id: PanelId) => void;
  onTabAdd: () => void;
  onTabClose: (id: PanelId) => void;
}
```

**仕様:**

- 各タブにパネルのタイトルを表示
- アクティブタブは視覚的に強調（背景色の変更）
- 各タブに「×」ボタンを表示（パネルが1つしかない場合は非表示）
- 右端に「+」ボタンで新しいタブを追加
- タブクリックでアクティブパネルを切り替え
- タブがコンテナ幅を超えた場合、水平スクロール可能

**スタイル:** `src/web/components/styles/TabBar.scss`

- タブバー: `display: flex`, 水平配置, `overflow-x: auto`
- 各タブ: パディング、ボーダー、ホバー効果
- アクティブタブ: 背景色の差異、下部ボーダー
- 閉じるボタン: タブ内右側に小さく配置

### CircuitContainer の変更

`CircuitContainer` 内部で `useSimulation` の戻り値が変更される（`cellStates` → `getCellStates(panelId)`）ため、アクティブパネルの `cellStates` を取得するように修正する。

```typescript
// 変更箇所
const activePanelId = useAtomValue(activePanelIdAtom);
const { getCellStates, ...simulation } = useSimulation(factory);
const cellStates = getCellStates(activePanelId);
```

その他の atom 操作（`circuitInputAtom`, `viewportOffsetAtom`, `cellSizeAtom`）はインターフェース不変のため、変更不要。

### ページレイアウトの変更

`src/web/pages/index.tsx` のレイアウト構成を変更する。

```
変更前:
┌──────────────────────┐
│ Header               │
├──────────────────────┤
│ CircuitContainer     │
│ (Toolbar + Grid +    │
│  ExecutionPanel)     │
└──────────────────────┘

変更後:
┌──────────────────────┐
│ Header               │
├──────────────────────┤
│ Toolbar              │
├──────────────────────┤
│ TabBar               │
├──────────────────────┤
│ Grid Area            │
│ (CircuitContainer)   │
├──────────────────────┤
│ ExecutionPanel       │
└──────────────────────┘
```

**変更点:**

- `TabBar` を `Toolbar` と `Grid Area` の間に配置
- `Toolbar` と `ExecutionPanel` はグローバルな制御のため、`CircuitContainer` の外に配置を検討（現状 `CircuitContainer` 内にあるが、分離すると props のバケツリレーが増えるため、Phase 1 では現状維持でも可）

### TabBar の接続

`CircuitContainer` または `index.tsx` 内で TabBar を接続する。

```typescript
// TabBar のイベントハンドラ
const handleTabAdd = () => {
  const panels = get(panelsAtom);
  const { panels: newPanels, newId } = createPanel(panels);
  set(panelsAtom, newPanels);
  set(activePanelIdAtom, newId);
  // シミュレーション実行中ならリセット
};

const handleTabClose = (id: PanelId) => {
  const panels = get(panelsAtom);
  const result = removePanel(panels, id);
  if (result === null) return; // 最後の1つは削除不可
  set(panelsAtom, result);
  // アクティブパネルが削除された場合、隣接パネルに切り替え
  // viewportOffsetsAtom / cellSizesAtom のクリーンアップ
  // シミュレーション実行中ならリセット
};

const handleTabSelect = (id: PanelId) => {
  set(activePanelIdAtom, id);
};
```

**配置の判断:** TabBar の接続ロジックは `CircuitContainer` 内に配置する。理由：シミュレーションのリセット呼び出しが必要であり、`useSimulation` フックは `CircuitContainer` 内で使用されるため。

## Phase 2: 画面分割

### SplitView コンポーネント（新規）

`LayoutNode`（再帰的なツリー構造）をレンダリングするコンポーネント。

**ファイル:** `src/web/components/SplitView.tsx`

**Props:**

```typescript
interface SplitViewProps {
  layout: LayoutNode;
  renderPane: (panelId: PanelId) => React.ReactNode;
}
```

**仕様:**

- `PaneNode` の場合: `renderPane(panelId)` を呼び出してペインを描画
- `SplitNode` の場合: CSS Flexbox で2つの子を分割表示
  - `direction: 'horizontal'` → 左右分割
  - `direction: 'vertical'` → 上下分割
  - `ratio` → 分割比率（`flex-basis` で実現）
- 分割境界にドラッグハンドルを配置し、マウスドラッグで `ratio` を調整可能

**スタイル:** `src/web/components/styles/SplitView.scss`

### PaneHeader コンポーネント（新規）

各ペインの上部に表示するヘッダー。表示中のパネル名と分割操作ボタンを含む。

**ファイル:** `src/web/components/PaneHeader.tsx`

**Props:**

```typescript
interface PaneHeaderProps {
  panelTitle: string;
  onSplitHorizontal: () => void;
  onSplitVertical: () => void;
  onClosePane: () => void;
}
```

**仕様:**

- パネルタイトルを表示
- 「⫼」ボタン: 水平分割
- 「⫞」ボタン: 垂直分割
- 「×」ボタン: このペインを閉じる（分割を解除し、もう一方のペインのみ残る）
- 単一ペイン時は「×」ボタンを非表示

### 分割操作のフロー

1. ユーザが PaneHeader の「Split Right」ボタンをクリック
2. 現在の `PaneNode` を `SplitNode` に置き換え:
   - `direction: 'horizontal'`
   - `ratio: 0.5`
   - `first`: 元の PaneNode
   - `second`: 新しい PaneNode（新規パネルを作成、または既存パネルを選択）
3. `layoutAtom` を更新し、分割ビューが描画される
4. 「×」ボタンでペインを閉じると、親の `SplitNode` がもう一方の子 `PaneNode` に置き換わる

### Phase 2 での追加考慮事項

- 各ペインが独立したビューポート状態を持つ必要がある（同じパネルを2ペインで表示した場合、独立スクロール・ズーム）
- ペイン ID をキーにしたビュー状態管理への拡張が必要
- `useGridDrag` / `useGridZoom` がペインごとに動作するよう、ペインコンテキストの導入を検討
