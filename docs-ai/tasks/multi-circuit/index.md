# 複数回路の編集・表示

## ステータス

- [ ] Phase 1: タブによる複数回路の管理
  - [ ] パネル状態管理の実装（panelAtom.ts, 型定義, jotai-optics 導入）
  - [ ] circuitAtom / viewportAtom のパネル対応リファクタ（splitAtom 活用）
  - [ ] TabBar コンポーネントの実装
  - [ ] CircuitContainer のパネル対応
  - [ ] マルチ回路シミュレーションの実装
  - [ ] テストの作成・既存テストの修正
- [ ] Phase 2: 画面分割
  - [ ] レイアウトツリーの状態管理（layoutAtom.ts）
  - [ ] SplitView / PaneHeader コンポーネントの実装
  - [ ] テストの作成

## 概要

複数の回路を同時に編集・表示できるようにする。タブで回路を切り替え、追加・削除が可能。さらに画面を分割して複数の回路を同時に表示する機能も提供する。

シミュレーション実行時は、すべてのパネルの回路が同時にシミュレートされる。

## 現状

- 単一の `circuitInputAtom` でひとつの回路のみ管理
- ビューポート状態（`viewportOffsetAtom`, `cellSizeAtom`）もグローバルに1つ
- `useSimulation` フックは単一の `ISimulator` インスタンスを管理
- `CircuitContainer` がすべての状態とフックを統合し単一の回路を表示

## 設計方針

### Phase 1: タブによる複数回路の管理

「パネル（Panel）」を単位として回路を管理する。各パネルが独自の回路データを持ち、ビュー状態（ビューポート位置・セルサイズ）もパネルごとに独立する。タブ UI でパネル間を切り替える。

既存の Atom の読み書きインターフェース（`circuitInputAtom`, `viewportOffsetAtom`, `cellSizeAtom`）は維持し、内部実装をアクティブパネルへの委譲に変更する。これにより既存のフック（`useGridDrag`, `useGridZoom`, `useCellSelection`）は最小限の変更でパネル対応される。

シミュレーションは全パネルの回路に対して同時に実行する。各回路につき独立した `ISimulator` インスタンスを使用し、全シミュレータを同一タイミングでティックする。

| ドキュメント | 内容 |
| --- | --- |
| [state-management.md](state-management.md) | PanelState 統合構造体・splitAtom / focusAtom によるAtom分割・既存インターフェースの維持方針 |
| [components.md](components.md) | TabBar / ページレイアウト / SplitView（Phase 2） |
| [simulation.md](simulation.md) | マルチ回路シミュレーションの設計 |

### Phase 2: 画面分割

再帰的なレイアウトツリーにより画面を分割し、複数のパネルを同時に表示する。Phase 1 完了後に着手。

詳細は [components.md](components.md) の「Phase 2: 画面分割」セクションを参照。

## 変更対象ファイル

### Phase 1

```
src/web/
├── types/
│   └── circuit.ts              (修正) PanelId, PanelData 型の追加
├── stores/
│   ├── panelAtom.ts            (新規) パネル管理 Atom（splitAtom）・パネル操作関数
│   ├── circuitAtom.ts          (修正) アクティブパネルへの委譲
│   └── viewportAtom.ts         (修正) activePanelAtom 経由のビュー状態アクセス
├── components/
│   ├── TabBar.tsx              (新規) タブ UI
│   ├── GridView.tsx            (変更なし)
│   ├── Toolbar.tsx             (変更なし) ※cellSizeAtom 経由で自動対応
│   └── ExecutionPanel.tsx      (変更なし)
├── containers/
│   └── CircuitContainer.tsx    (修正) useSimulation の戻り値変更に対応
├── hooks/
│   ├── useCellSelection.ts     (変更なし) ※circuitInputAtom 経由で自動対応
│   ├── useGridDrag.ts          (変更なし) ※viewportOffsetAtom 経由で自動対応
│   ├── useGridZoom.ts          (変更なし) ※cellSizeAtom 経由で自動対応
│   └── useSimulation.ts        (修正) マルチ回路対応
├── services/
│   └── simulationService.ts    (変更なし) ※ISimulatorFactory は回路単位で使用
└── pages/
    └── index.tsx               (修正) TabBar の配置
src/tests/web/
├── panelAtom.spec.ts           (新規) パネル操作のテスト
├── circuitAtom.spec.ts         (修正) パネル対応テストの追加
├── viewportAtom.spec.ts        (修正) パネル対応テストの追加
├── useSimulation.spec.tsx      (修正) マルチ回路テストの追加
└── TabBar.spec.tsx             (新規) タブ UI のテスト
src/web/components/styles/
└── TabBar.scss                 (新規) タブのスタイル
```

### Phase 2

```
src/web/
├── stores/
│   └── layoutAtom.ts           (新規) レイアウトツリー管理
├── components/
│   ├── SplitView.tsx           (新規) 分割ビューレンダラ
│   └── PaneHeader.tsx          (新規) ペインヘッダー
└── pages/
    └── index.tsx               (修正) SplitView の統合
src/tests/web/
├── layoutAtom.spec.ts          (新規)
└── SplitView.spec.tsx          (新規)
src/web/components/styles/
├── SplitView.scss              (新規)
└── PaneHeader.scss             (新規)
```

## 制約・注意事項

- `editorModeAtom` はグローバル（全パネル共有）のまま維持
- パネル追加時、デフォルトの空回路で初期化（viewportOffset / cellSize もデフォルト値を含む `PanelState` で生成）
- パネル削除時、最後の1つは削除不可
- シミュレーション実行中にパネルを追加・削除した場合、シミュレーションをリセットする（ティック不整合を防ぐため）
- lgcell2-core の WASM シミュレータは回路ごとに独立したインスタンスを使用
- `jotai-optics` / `optics-ts` を追加パッケージとして導入
- Phase 2 の画面分割は Phase 1 完了後に着手し、Phase 1 の設計を壊さないように拡張する
