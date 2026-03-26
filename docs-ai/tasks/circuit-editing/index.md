# 回路エディタ 編集機能

## ステータス

**未着手**

- [ ] エディタモードの型定義・Atom追加
- [ ] Toolbar をモード選択UIに変更
- [ ] スクロールを右クリックに変更
- [ ] セル選択機能の実装
- [ ] Wire追加・削除のロジック実装
- [ ] テストの追加・修正

## 概要

GridView上で回路を編集できるようにする。ツールバーでモードを切り替え、セルをクリックしてWireの追加・削除を行う。マウス操作体系も変更し、左クリックをセル選択、右クリックをスクロールに割り当てる。

## 現状

- Toolbar は Wire種別（Positive/Negative）の表示のみで、編集機能は未実装
- 左クリックドラッグでグリッドをスクロール（useGridDrag）
- 回路データは `circuitInputAtom`（WasmCircuitInput）から `circuitAtom`（Circuit）を派生して描画
- セルのクリックやインタラクションは存在しない

## サブドキュメント

| ドキュメント | 内容 |
|---|---|
| [interaction.md](interaction.md) | マウス操作・モード・セル選択・Wire操作 |
| [state-management.md](state-management.md) | Jotai Atom設計・回路データの変更 |

## 変更対象ファイル

### 新規作成

```
src/web/
├── hooks/
│   └── useCellSelection.ts      # セル選択・Wire操作のカスタムフック
└── stores/
    └── editorAtom.ts             # エディタモード・選択状態のAtom
```

### 変更

```
src/web/
├── types/
│   └── circuit.ts                # EditorMode 型の追加
├── components/
│   ├── Toolbar.tsx               # モード選択UIへ変更
│   ├── GridView.tsx              # セルクリック・右クリックスクロール対応
│   └── styles/
│       ├── toolbar.scss          # モードボタンのスタイル追加
│       └── gridView.scss         # 選択済みセルのスタイル・カーソル変更
├── containers/
│   └── CircuitContainer.tsx      # 新しいAtom・フックの統合
├── hooks/
│   └── useGridDrag.ts            # 右クリックドラッグへ変更
└── stores/
    └── circuitAtom.ts            # circuitInputAtom の書き込み対応
```

### テスト

```
src/tests/web/
├── useGridDrag.spec.ts           # 右クリックドラッグへの変更に追従
├── useCellSelection.spec.ts      # セル選択・Wire操作のテスト（新規）
└── editorAtom.spec.ts            # エディタAtomのテスト（新規）
```

## 制約・注意事項

- モードは今後も増える（コピーペーストなど）。拡張しやすいunion型で設計する
- シミュレーション実行中の編集操作については、今回は考慮しない（シミュレーション停止中のみ編集可能とする制約は設けない）
- 回路データの変更は `circuitInputAtom` を更新することで `circuitAtom` の再派生を通じて画面に反映される
