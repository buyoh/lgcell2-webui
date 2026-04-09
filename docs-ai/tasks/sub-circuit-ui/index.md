# サブ回路 UI

## ステータス

- [ ] Phase 1: データモデル・状態管理の変更
  - [ ] `CircuitRef` 判別共用体型の定義（`MainCircuitRef | SubCircuitRef`）
  - [ ] `projectAtom` の導入（単一 `WasmCircuitInput` をプロジェクト全体の真のソースとする）
  - [ ] `PanelState` から `circuitInput` を除去し、`circuitRef: CircuitRef` に変更
  - [ ] `circuitInputAtom` を `projectAtom` + `activeCircuitRefAtom` からの派生に書き換え
  - [ ] サブ回路 CRUD 操作関数の実装
  - [ ] テストの作成・既存テストの修正
- [ ] Phase 2: UI コンポーネントの変更
  - [ ] 画面分割機能の削除（SplitView, PaneHeader, layoutAtom）
  - [ ] CircuitListSidebar コンポーネントの新規実装
  - [ ] CreateSubCircuitDialog コンポーネントの新規実装
  - [ ] TabBar の変更（サブ回路対応・`circuitRef.main` による Main 視覚的区別・全タブ閉じる可）
  - [ ] CircuitContainer のレイアウト変更（左サイドバー追加）
  - [ ] テストの作成・既存テストの修正
- [ ] Phase 3: 回路管理ロジックの統合
  - [ ] Main 回路の保護（サイドバーからの削除不可）
  - [ ] タブの開閉とサイドバーからの再オープン（タブ 0 個許容）
  - [ ] サブ回路の識別子バリデーション
  - [ ] シミュレーションの統合（Main 回路 + サブ回路モジュール）
  - [ ] テストの作成

## 概要

`lgcell2-core`（WASM モジュール）にサブ回路機能が実装された。WebUI の複数回路編集機能を「サブ回路を設計するためのエディタ」に置き換える。

### 変更の要旨

- **現状**: 各パネルが独立した `WasmCircuitInput` を保持し、複数の無関係な回路を同時に編集可能
- **変更後**: 単一のプロジェクト（`WasmCircuitInput`）を管理し、Main 回路 + サブ回路定義をタブで切り替えて編集

### 主要要件

1. **Main 回路**: `Main` という表示名を持ち、削除不可。`CircuitRef` 判別共用体（`{main: true}` vs `{main: false, id: "..."}`）により構造的に識別されるため、サブ回路の識別子に "Main" が使われても衝突しない。スタイルによる視覚的区別も適用
2. **サブ回路作成**: ポップアップダイアログで識別子を指定して追加
3. **左サイドバー**: 回路一覧（Main + サブ回路）を表示。サイドバーから回路を選択してタブとして開く
4. **タブ**: すべてのタブを閉じることが可能（Main 含む、タブ 0 個許容）。タブを閉じても回路データは削除されない。サイドバーから再オープン可能
5. **画面分割の削除**: 現在の SplitView / PaneHeader を削除

### 削除される機能

- 独立した複数回路の同時編集
- 画面分割（SplitView）
- タブの「+」ボタンによる新規回路追加（サブ回路作成はサイドバーから）

## UI レイアウト

```
変更前:
┌──────────────────────────────────┐
│ Header                           │
├──────────────────────────────────┤
│ Toolbar                          │
├──────────────────────────────────┤
│ TabBar  [Circuit 1 ×][Circuit 2 ×][+]│
├──────────────────────────────────┤
│ SplitView / GridView             │
├──────────────────────────────────┤
│ ExecutionPanel                   │
└──────────────────────────────────┘

変更後:
┌──────────────────────────────────┐
│ Header                           │
├──────────────────────────────────┤
│ Toolbar                          │
├────────┬─────────────────────────┤
│ Circuit│ TabBar [Main][inv ×]    │
│ List   ├─────────────────────────┤
│        │ GridView                │
│ [Main] │                         │
│  inv   │                         │
│  nand  │                         │
│        │                         │
│ [+ Add]│                         │
├────────┴─────────────────────────┤
│ ExecutionPanel                   │
└──────────────────────────────────┘
```

## サブ回路仕様（lgcell2-core）

詳細は `local/spec/sub-circuit.md` を参照。要点:

- `WasmCircuitInput.subs`: サブ回路定義のマップ（キー: 識別子, 値: `WasmSubCircuitInput`）
- `WasmCircuitInput.modules`: Main 回路に配置されたサブ回路モジュールインスタンス
- 各サブ回路は `wires`, `sub_input`, `sub_output` を持つ
- サブ回路内で別のサブ回路をネスト可能（循環参照は禁止）

## ドキュメント

| ドキュメント | 内容 |
| --- | --- |
| [state-management.md](state-management.md) | projectAtom の導入・PanelState の変更・回路データの派生・CRUD 操作 |
| [components.md](components.md) | CircuitListSidebar・CreateSubCircuitDialog・TabBar 変更・レイアウト変更 |

## 変更対象ファイル

### Phase 1: データモデル・状態管理

```
src/web/
├── types/
│   └── circuit.ts              (修正) PanelState からcircuitInput 除去、circuitRef: CircuitRef 追加、CircuitRef 型定義
├── stores/
│   ├── projectAtom.ts          (新規) プロジェクト全体の WasmCircuitInput 管理
│   ├── panelAtom.ts            (修正) createPanel → openCircuitTab、circuitRef ベース、タブ 0 個許容
│   └── circuitAtom.ts          (修正) circuitInputAtom を projectAtom + activeCircuitRefAtom から派生
└── tests/web/
    ├── projectAtom.spec.ts     (新規) プロジェクト CRUD テスト
    └── panelAtom.spec.ts       (修正) 新しい PanelState に対応
```

### Phase 2: UI コンポーネント

```
src/web/
├── components/
│   ├── CircuitListSidebar.tsx  (新規) 左サイドバー
│   ├── CreateSubCircuitDialog.tsx (新規) サブ回路作成ダイアログ
│   ├── TabBar.tsx              (修正) Main の視覚的区別、+ ボタン削除
│   ├── SplitView.tsx           (削除)
│   └── PaneHeader.tsx          (削除)
├── components/styles/
│   ├── circuitListSidebar.scss (新規)
│   ├── createSubCircuitDialog.scss (新規)
│   └── tabBar.scss             (修正)
├── containers/
│   └── CircuitContainer.tsx    (修正) レイアウト変更、サイドバー統合
├── stores/
│   └── layoutAtom.ts           (削除)
└── tests/web/
    ├── CircuitListSidebar.spec.tsx (新規)
    ├── CreateSubCircuitDialog.spec.tsx (新規)
    ├── TabBar.spec.tsx          (修正)
    ├── SplitView.spec.tsx       (削除)
    └── PaneHeader.spec.tsx      (削除)
```

### Phase 3: 回路管理ロジックの統合

```
src/web/
├── hooks/
│   ├── useSimulation.ts        (修正) 単一プロジェクトのシミュレーション
│   └── PaneAtomsContext.ts     (修正) SplitView 依存を除去
├── containers/
│   └── CircuitContainer.tsx    (修正) シミュレーション統合
└── tests/web/
    └── useSimulation.spec.tsx  (修正)
```
