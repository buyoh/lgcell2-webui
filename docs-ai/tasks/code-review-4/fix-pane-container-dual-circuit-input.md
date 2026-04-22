# PaneContainer の回路入力二重取得

`PaneContainer` が props と `resolveCircuitInput(project, ...)` の 2 経路から回路入力を取得しており、Single Source of Truth に反している。

作成日: 2026-04-23
ステータス: 未着手
重要度: medium
元タスク: code-review-4 #7

## 背景・動機

`PaneContainer` は:
- props 経由で `circuitInput`（= `circuitInputAtom`、アクティブパネル分）を受け取り `useGridInteraction` へ渡す
- 同時に `resolveCircuitInput(project, panel.circuitRef)` で描画用データを再取得

現状アクティブパネル専用なので両者は一致するが、描画と編集で入力の源泉が異なり混乱を招く。

## 問題点

- 描画に使う `paneCircuitInput` と `useGridInteraction` に渡す `circuitInput` の取得元が異なる
- 将来的に非アクティブペインを描画する場合、props の `circuitInput` は誤った値になる
- DRY / Single Source of Truth 違反

## 設計・方針

- `PaneContainer` から `circuitInput` / `setCircuitInput` props を廃止
- `panel.circuitRef` から `projectAtom` を介して読み書きする setter を内部で構築
  - `circuitInputAtom` のペイン版を `usePaneScopedAtoms` で提供する方式
- `useGridInteraction` に渡す入力もこの局所 atom から取得

## 影響範囲

- `src/web/containers/PaneContainer.tsx`
- `src/web/containers/CircuitContainer.tsx`
- `src/web/hooks/usePaneScopedAtoms.ts`
- 関連テスト
