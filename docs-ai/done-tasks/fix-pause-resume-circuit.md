# fix: pause中の回路変更がplay再開時に反映されないバグを修正

## 問題

pause → 回路変更 → play の操作で、変更した回路が反映されずに古い回路のまま実行されていた。

## 原因

`useSimulation` の `start()` が `statusRef.current === 'stopped'` の場合のみシミュレータを再生成しており、`paused` 状態から再開する際に回路が変更されていてもシミュレータを再利用していた。

## 修正内容

- `lastCircuitInputRef` を追加し、シミュレータ生成時に使用した `circuitInput` の参照を保持。
- `start()` で `paused` 状態から再開する際、`circuitInputRef.current !== lastCircuitInputRef.current` であればシミュレータを再生成するよう修正。
- 回路が変更されていなければ従来通りシミュレータを再利用する。

## 変更ファイル

- `src/web/hooks/useSimulation.ts`
- `src/tests/web/useSimulation.spec.tsx`（テストケース追加）
