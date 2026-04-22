# viewportOffsetAtom の undefined クラッシュ

`viewportOffsetAtom` で `activePanelAtom` が undefined の場合に null チェックが無く、タブ 0 件時にクラッシュする。

作成日: 2026-04-23
ステータス: 未着手
重要度: medium
元タスク: code-review-4 #4

## 背景・動機

`activePanelAtom` は `activePanelIdAtom` が null、または対応パネルが存在しないとき `undefined` を返す。同ファイルの `cellSizeAtom` は `if (!panelAtom) return 60;` でガードしているが、`viewportOffsetAtom` にはこのガードが無い。

## 問題点

```ts
export const viewportOffsetAtom = atom(
  (get) => {
    const panelAtom = get(activePanelAtom);
    return get(panelAtom).viewportOffset;  // panelAtom は undefined でありうる
  },
```

同一モジュール内でガードの有無が不一致。

## 設計・方針

- getter: `if (!panelAtom) return { x: 0, y: 0 };` でガード
- setter: `if (!panelAtom) return;` を追加

## 影響範囲

- `src/web/stores/viewportAtom.ts` のみ
- 新規テスト:「タブ 0 件時のアクセスで例外にならない」を追加推奨
