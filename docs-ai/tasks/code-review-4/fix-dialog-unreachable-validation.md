# CreateSubCircuitDialog の到達不能バリデーション

`CreateSubCircuitDialog` の `handleSubmit` 内に到達不能なバリデーション分岐がある。

作成日: 2026-04-23
ステータス: 未着手
重要度: low
元タスク: code-review-4 #11

## 背景・動機

`inputCount` / `outputCount` は `onChange` 側で `Math.max(0, Math.min(16, ...))` によりクランプされるため、`handleSubmit` 内の `inputCount < 0 || outputCount < 0` チェックは到達しない。

## 問題点

```ts
if (inputCount < 0 || outputCount < 0) {
  setError('ポート数は0以上にしてください');
  return;
}
```

このブランチはデッドコード。

## 設計・方針

- このバリデーションブロックを削除する
- または、クランプ処理を `onChange` から削除し、バリデーション側で弾く形に統一する

## 影響範囲

- `src/web/components/CreateSubCircuitDialog.tsx` のみ
