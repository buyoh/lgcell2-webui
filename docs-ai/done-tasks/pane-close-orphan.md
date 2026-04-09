# ペイン閉じ時のパネル孤立問題

**重要度: medium**
**元タスク: code-review-2.md #3**
**ステータス: 対象コード削除により解消**

> `handleClosePane` と `layoutAtom` は sub-circuit-ui タスクで SplitView とともに削除されたため、この問題は解消済み。

## 問題点

`handleClosePane` はレイアウトツリーからペインを除去するが、`panelsAtom` からパネルを削除しない。結果として：

- TabBar にタブが残るが、そのタブに対応するペインがレイアウトに存在しない
- タブをクリックしても `setActivePanelId` が呼ばれるだけで、パネルの内容を表示する場所がない
- 「幽霊タブ」が発生する

一方 `handleTabClose` は `panelsAtom` と `layoutAtom` の両方から正しく削除している。

## 違反するルール / 設計原則

- データの一貫性（パネルリストとレイアウトツリーの不整合）
- ユーザーの期待に反する UI 動作

## 解決策

**案A**: `handleClosePane` でもパネルを `panelsAtom` から削除し、`handleTabClose` と同じ動作にする。

**案B**: `handleClosePane` の後、パネルのタブを選択したときにレイアウトにペインを復元するロジックを追加する。

**案C**: ペイン閉じ時に、レイアウトに存在しないパネルを TabBar に表示しないようフィルタする。

## 影響範囲

- `CircuitContainer.tsx`
- 案A が最も単純。案B/C はタブ復元 UX が必要で追加の設計が必要。
