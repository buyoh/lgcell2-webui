# CircuitContainer の単一責任原則 (SRP) 違反

**重要度: medium**
**元タスク: code-review-2.md #2**

## 問題点

`CircuitContainer.tsx` が以下の責務を1ファイルに集約している：

- タブ管理（追加・削除・選択）
- サブ回路管理（追加・削除・バリデーション）
- シミュレーション制御の接続
- セル選択の接続
- ペインごとの Atom 生成（`ActivePaneContent` 内部コンポーネント）

特に `ActivePaneContent` は `useMemo` で複数の派生 Atom（`vpAtom`, `csAtom`, `syncBoundsAtom`）を生成しており、実質的にストア層のロジックがコンポーネント内に埋め込まれている。

> **注**: 以前はレイアウトツリー管理も責務に含まれていたが、sub-circuit-ui タスクで SplitView が削除されたため解消。

## 違反するルール / 設計原則

- copilot-instructions.md「単一責任原則に従い、モジュール・構造体を分割する」
- コンポーネント層とストア層の関心の分離

## 解決策

**案A**: `PaneContent` を独立したコンテナコンポーネント `PaneContainer.tsx` に分離し、ペインごとの Atom 生成ロジックも分離する。

**案B**: タブ操作・レイアウト操作を専用のカスタムフック（`useTabManagement`, `useLayoutManagement`）に抽出する。

## 影響範囲

- `CircuitContainer.tsx` → 新規ファイル作成
- 既存テストへの影響は小さい（内部リファクタリング）

## 実施内容

- `ActivePaneContent` を `PaneContainer.tsx` へ分離
- ペインごとの Atom 生成・bounds 同期ロジックを `usePaneScopedAtoms.ts` に抽出
- `CircuitContainer.tsx` はオーケストレーション責務に限定し、分離コンテナを呼び出す形に変更

## テスト

- 追加: `src/tests/web/usePaneScopedAtoms.spec.tsx`
	- `viewportOffsetAtom` / `cellSizeAtom` の read-write 反映
	- `syncBoundsAtom` の差分補正
	- `cellSize` 変更時の補正量反映
- 実行結果:
	- `npm test -- usePaneScopedAtoms.spec.tsx` : pass
	- `npm test` : pass (21 suites, 179 tests)

## 進捗

- [x] 設計修正方針の確定
- [x] 実装
- [x] テスト追加
- [x] テスト実行
- [x] 完了（done-tasks へ移動予定）
