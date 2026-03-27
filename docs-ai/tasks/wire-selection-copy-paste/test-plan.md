# テスト計画

## 方針

- 既存ポリシーに従い、リモートアクセスや実ファイル作成を伴うテストは作らない
- 追加機能は Unit-Fake と Feature-Fake を中心に検証する
- Paste の重複エラーは回路非破壊性（ロールバック）を必ず確認する

## Unit-Fake

## `useWireRectSelection.spec.ts`（新規）

- 矩形接触セルの算出が期待どおりである
- 両端点が含まれる Wire のみ選択される
- `Ctrl` なしで選択置換される
- `Ctrl` ありで選択が追加される
- 空選択時のクリア/維持ルールが仕様どおりである

## `useWireClipboard.spec.ts`（新規）

- Copy で `origin=minX,minY` と相対座標 Wire が保存される
- Delete で選択 Wire のみ削除される
- Paste 成功時に相対座標維持で追加される
- Paste 失敗（重複）時に追加されず false を返す
- Paste 失敗時に既存回路が不変である

## `editorAtom.spec.ts`（更新）

- 追加 Atom の初期値確認
- エラー Atom の更新・クリア確認

## Feature-Fake

## `GridView.spec.tsx`（更新）

- `select-rect` でドラッグ矩形が表示される
- ドラッグ終了で該当 Wire がハイライトされる
- `Ctrl` ドラッグでハイライトが追加される
- `paste` モードでセルクリック時に `pasteAt` が呼ばれる

## `Toolbar.spec.tsx`（新規または更新）

- `SelectRect` / `Paste` モードボタンが表示される
- `Copy` / `Delete` ボタン活性制御が選択状態に追従する

## 回帰テスト

- `useCellSelection.spec.ts` を更新し、既存モードで従来動作が維持されることを確認
- `select-rect` / `paste` モードではセル2点選択ロジックが発火しないことを確認

## 実行コマンド

```bash
npm test -- src/tests/web/useWireRectSelection.spec.ts
npm test -- src/tests/web/useWireClipboard.spec.ts
npm test -- src/tests/web/GridView.spec.tsx
npm test -- src/tests/web/useCellSelection.spec.ts
npm test
```

## 完了条件

- 追加・更新したテストがすべて成功する
- 既存テストの意図しない失敗が増えていない
- 重複 Paste エラー時の非破壊性をテストで担保している
