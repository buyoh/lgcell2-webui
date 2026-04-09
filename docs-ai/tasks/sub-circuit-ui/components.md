# UI コンポーネント設計

## Phase 2 で削除するコンポーネント

### SplitView の削除

画面分割機能はサブ回路エディタの用途では不要なため削除する。

**削除対象:**

- `src/web/components/SplitView.tsx`
- `src/web/components/styles/splitView.scss`
- `src/web/components/PaneHeader.tsx`
- `src/web/components/styles/paneHeader.scss`
- `src/web/stores/layoutAtom.ts`
- `src/tests/web/SplitView.spec.tsx`
- `src/tests/web/PaneHeader.spec.tsx`

**注意:** ファイル削除時は `.trash/` ディレクトリへ移動する。

## ページレイアウトの変更

### CircuitContainer のレイアウト変更

```
変更前:
┌──────────────────────────────┐
│ Toolbar                      │
│ TabBar                       │
│ ┌──────────────────────────┐ │
│ │ SplitView / GridView     │ │
│ └──────────────────────────┘ │
│ ExecutionPanel               │
└──────────────────────────────┘

変更後:
┌──────────────────────────────┐
│ Toolbar                      │
│ ┌────────┬───────────────┐   │
│ │Sidebar │ TabBar         │   │
│ │        ├───────────────┤   │
│ │        │ GridView       │   │
│ │        │               │   │
│ └────────┴───────────────┘   │
│ ExecutionPanel               │
└──────────────────────────────┘
```

**CSS 構造:**

```scss
.circuit-container {
  display: flex;
  flex-direction: column;
  height: 100%;

  &__body {
    display: flex;
    flex: 1;
    overflow: hidden;
  }

  &__editor {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  &__grid-area {
    flex: 1;
    overflow: hidden;
    position: relative;
  }
}
```

**HTML 構造:**

```tsx
<div className="circuit-container">
  <Toolbar ... />
  <div className="circuit-container__body">
    <CircuitListSidebar ... />
    <div className="circuit-container__editor">
      <TabBar ... />
      <div className="circuit-container__grid-area">
        <GridView ... />
      </div>
    </div>
  </div>
  <ExecutionPanel ... />
</div>
```

## 新規コンポーネント

### CircuitListSidebar

左サイドバーに回路の一覧を表示するコンポーネント。

**ファイル:** `src/web/components/CircuitListSidebar.tsx`

**表示:**

```
┌──────────┐
│ Circuits │  ← ヘッダー
├──────────┤
│ ★ Main   │  ← Main 回路（常に先頭、アイコンで区別）
│   inv    │  ← サブ回路
│   nand   │  ← サブ回路
│          │
│ [+ 追加] │  ← サブ回路追加ボタン
└──────────┘
```

**Props:**

```typescript
interface CircuitListSidebarProps {
  circuitRefs: CircuitRef[];        // 回路参照一覧（Main が先頭）
  activeCircuitRef: CircuitRef | null; // 現在アクティブな回路参照（タブが無い場合 null）
  openCircuitRefs: CircuitRef[];    // 現在タブで開いている回路参照の一覧
  onCircuitSelect: (ref: CircuitRef) => void;    // 回路クリック（タブ開く + アクティブ化）
  onAddSubCircuit: () => void;                   // 追加ボタンクリック
  onDeleteSubCircuit: (ref: SubCircuitRef) => void; // サブ回路削除
}
```

**仕様:**

- Main 回路は常にリストの先頭に表示
- Main 回路は `ref.main === true` で識別し、アイコン（★）またはラベルで視覚的に区別
- Main 回路には削除ボタンを表示しない
- サブ回路はアルファベット順にソートして表示
- サブ回路にはホバー時に削除ボタン（×）を表示
- アクティブな回路は背景色で強調（`activeCircuitRef` が null の場合、強調なし）
- タブで開いている回路は開いているインジケータを表示（省略可）
- 「+ 追加」ボタンクリックで `CreateSubCircuitDialog` を表示

**スタイル:** `src/web/components/styles/circuitListSidebar.scss`

- サイドバー幅: 固定幅（`180px` 程度）
- 背景色: エディタ領域より暗いトーン
- 各回路アイテム: パディング、ホバー効果、アクティブ時の背景色変更
- Main 回路: 特別なスタイル（太字、アイコン付き）

### CreateSubCircuitDialog

サブ回路の識別子を指定するポップアップダイアログ。

**ファイル:** `src/web/components/CreateSubCircuitDialog.tsx`

**表示:**

```
┌─────────────────────────┐
│ サブ回路の追加           │
├─────────────────────────┤
│ 識別子:                  │
│ ┌─────────────────────┐ │
│ │                     │ │
│ └─────────────────────┘ │
│ (エラーメッセージ)       │
│                         │
│        [キャンセル] [追加]│
└─────────────────────────┘
```

**Props:**

```typescript
interface CreateSubCircuitDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (name: string) => void;
  validateName: (name: string) => string | null;  // null = valid、string = エラーメッセージ
}
```

**仕様:**

- モーダルダイアログとして表示（背景をオーバーレイ）
- 識別子入力フィールドにフォーカスを自動設定
- 入力時にリアルタイムでバリデーション表示
  - 空文字: 「識別子を入力してください」
  - 重複: 「同名のサブ回路が既に存在します」
  - 注: `"Main"` は予約名チェック不要。`CircuitRef` が構造的に区別するため
- Enter キーで追加、Escape キーでキャンセル
- バリデーションエラーがある場合は「追加」ボタンを無効化

**スタイル:** `src/web/components/styles/createSubCircuitDialog.scss`

- オーバーレイ: 半透明の黒背景
- ダイアログ: 中央配置、白背景、角丸
- エラーメッセージ: 赤文字

## 既存コンポーネントの変更

### TabBar の変更

**変更点:**

1. 「+」ボタンの削除（サブ回路追加はサイドバーから）
2. Main タブに「★」アイコンを付けて視覚的に区別（`circuitRef.main` で判定）
3. Props の変更（`activePanelId` が `null` 許容、`onTabAdd` 削除）

**新しい Props:**

```typescript
interface TabBarProps {
  panels: PanelState[];
  activePanelId: PanelId | null;  // タブが0個の場合は null
  onTabSelect: (id: PanelId) => void;
  onTabClose: (id: PanelId) => void;
}
```

- `onTabAdd` を削除
- `activePanelId` が `null` の場合（タブ 0 個）はタブバーは空で表示
- `panels` は `PanelState[]`（`circuitRef` を使ってタブ表示名とスタイルを決定）
- Main タブの判定は `panel.circuitRef.main` で行う（文字列比較ではない）
- すべてのタブに「×」ボタンを表示（Main 含む。タブを閉じても回路は削除されない）

**スタイル変更:**

```scss
.tab-bar__tab--main {
  // Main タブの区別スタイル
  font-weight: bold;

  .tab-bar__tab-title::before {
    content: '★ ';
    // アイコンで区別
  }
}
```

Main タブかどうかの判定は `panel.circuitRef.main` を使用し、CSS クラス `tab-bar__tab--main` を付与する。

### CircuitContainer の変更

**主な変更点:**

1. `SplitView` を `GridView` の直接レンダリングに置き換え
2. `CircuitListSidebar` をレイアウトに追加
3. `handleTabAdd` を削除し、`handleAddSubCircuit` に置き換え
4. `handleSplit` / `handleClosePane` / `handleRatioChange` を削除
5. `PaneContent` の簡略化（SplitView 関連処理の除去）

### PaneAtomsContext の変更

SplitView が無くなるため、ペインごとの Atom コンテキスト構造を簡略化する。
アクティブパネルの viewportOffset / cellSize を直接参照する形に変更し、
`PaneAtomsContext` 自体の必要性を再評価する。

**方針:** SplitView が存在しないため、以前のように各ペインが独立した Atom を持つ必要はない。
`circuitAtom.ts` で定義されている `viewportOffsetAtom` / `cellSizeAtom`（activePanelAtom からの focusAtom）をそのまま使用可能であれば、`PaneAtomsContext` は不要になる可能性がある。
ただし `syncBoundsAtom` の処理は残す必要があるため、`PaneAtomsContext` を維持し、中身を簡略化する方向とする。

## テスト

### 新規テスト

- `CircuitListSidebar.spec.tsx`: サイドバーの表示・クリック・削除操作
- `CreateSubCircuitDialog.spec.tsx`: ダイアログの入力・バリデーション・送信
- `projectAtom.spec.ts`: サブ回路の追加・削除・名前バリデーション

### 修正が必要なテスト

- `TabBar.spec.tsx`: Props 変更に対応、+ ボタンのテスト削除
- `panelAtom.spec.ts`: PanelState 変更対応
- `useSimulation.spec.tsx`: 単一プロジェクトのシミュレーション対応

### 削除するテスト

- `SplitView.spec.tsx`
- `PaneHeader.spec.tsx`
