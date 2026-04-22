# サブ回路ポート配置機能の配線漏れ

`place-input-port` / `place-output-port` モードのコールバックが CircuitContainer から PaneContainer に配線されておらず、ボタンを押しても何も起きない。関連する `relocateSubInput/Output`, `hasCircularDependency` API もテスト以外で未使用。

作成日: 2026-04-23
ステータス: 未着手
重要度: medium
元タスク: code-review-4 #3, #8

## 背景・動機

`sub-circuit-ports` タスクで以下が実装された:
- `EditorMode` に `place-input-port` / `place-output-port` を追加
- `Toolbar` にポート配置ボタンを追加
- `useGridInteraction` に `onPlaceInputPort` / `onPlaceOutputPort` コールバックを追加
- `projectAtom.ts` に `relocateSubInput`, `relocateSubOutput`, `validatePortRelocation`, `hasCircularDependency` を実装

しかし `CircuitContainer` からこれらのコールバック・ユーティリティを接続する配線が欠落している。

## 問題点

1. `CircuitContainer` が `<PaneContainer>` に `onPlaceInputPort` / `onPlaceOutputPort` を渡していない
2. `relocateSubInput`, `relocateSubOutput`, `validatePortRelocation` がテスト以外から呼び出されていない
3. `validateModulePlacement` で `hasCircularDependency` による循環参照チェックが行われていない

## 設計・方針

- `CircuitContainer` に `handlePlaceInputPort`, `handlePlaceOutputPort` を実装
  - `activeCircuitRef` が `SubCircuitRef` のときのみ動作
  - `validatePortRelocation` でバリデーション → `relocateSubInput/Output` で更新
- `handlePlaceModule` に `hasCircularDependency` チェックを追加
- 新規 Feature-Fake テストを追加

## 影響範囲

- `src/web/containers/CircuitContainer.tsx`（新ハンドラ追加 + PaneContainer へ配線）
- `src/web/services/circuitOperations.ts`（`validateModulePlacement` 内の循環チェック追加）
- テストの新規追加
