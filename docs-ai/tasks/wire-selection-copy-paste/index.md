# Wire 区間選択・コピー・削除・ペースト

## ステータス

**計画中**

- [ ] `select-rect` モードの追加
- [ ] `paste` モードの追加
- [ ] `Delete` / `Copy` ボタンの追加
- [ ] 矩形ドラッグによる Wire 選択の実装
- [ ] Ctrl+ドラッグによる追加選択の実装
- [ ] 選択 Wire のコピー・削除処理の実装
- [ ] ペースト処理の実装（重複辺エラーを含む）
- [ ] テスト追加・更新

## 概要

既存のセル2点選択ベースの編集操作に加えて、Wire 集合を対象とした矩形選択・コピー・削除・ペーストを実装する。今回の選択対象は **Wire のみ** とし、セル状態（シミュレーション結果）は選択・コピー対象に含めない。

## 要件

- エディタモードに `select-rect` と `paste` を追加する
- ツールバーに `Delete` / `Copy` ボタンを追加する
- ドラッグで作成した矩形に接触するセル集合を求め、その集合に両端を持つ Wire を選択する
- 選択操作の対象は Wire のみ（Cell state は不変）
- `Ctrl` を押しながらドラッグすると既存選択へ追加できる
- `Copy` / `Delete` は現在選択されている Wire 群に対して実行する
- `paste` モード時、セルクリック位置を基準にコピー済み Wire 群を相対座標維持で貼り付ける
- 貼り付け先で既存 Wire と辺が重複する場合はエラー扱いにする

## サブドキュメント

| ドキュメント | 内容 |
|---|---|
| [interaction.md](interaction.md) | モード・ドラッグ選択・コピー/削除・ペースト操作仕様 |
| [state-management.md](state-management.md) | Atom・型・フック責務・エラーハンドリング設計 |
| [test-plan.md](test-plan.md) | Unit-Fake / Feature-Fake テスト計画 |

## 変更対象ファイル

### 主な変更

```
src/web/
├── types/
│   └── circuit.ts                 # EditorMode 拡張、選択・クリップボード型
├── stores/
│   └── editorAtom.ts              # Wire 選択状態・コピー状態・UIエラー状態
├── hooks/
│   ├── useWireRectSelection.ts    # 矩形選択ロジック（新規）
│   ├── useWireClipboard.ts        # copy/delete/paste ロジック（新規）
│   └── useCellSelection.ts        # 既存セル2点操作との整合更新
├── components/
│   ├── Toolbar.tsx                # モード追加、Copy/Deleteボタン追加
│   ├── GridView.tsx               # 矩形ドラッグUI、Wireハイライト、pasteクリック
│   └── styles/
│       ├── toolbar.scss           # 新規ボタン状態スタイル
│       └── gridView.scss          # 選択矩形・選択Wireスタイル
└── containers/
    └── CircuitContainer.tsx       # 新規フックとAtomの接続
```

### テスト

```
src/tests/web/
├── useWireRectSelection.spec.ts   # 矩形選択とCtrl追加選択（新規）
├── useWireClipboard.spec.ts       # copy/delete/paste（新規）
├── GridView.spec.tsx              # ドラッグ矩形と選択可視化のUIテスト更新
├── useCellSelection.spec.ts       # 既存編集との共存条件を更新
└── editorAtom.spec.ts             # Atom追加分のテスト更新
```

## 制約・注意事項

- 既存の Wire 追加/削除（セル2点指定）機能は後方互換を維持する
- `paste` モードではクリック先セルが存在しない場合は貼り付けを行わない
- 重複判定は `(src.x, src.y, dst.x, dst.y, kind)` を一致条件とする
- エラー表示は非破壊（既存回路・選択状態を破壊しない）であること
