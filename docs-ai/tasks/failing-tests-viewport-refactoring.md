# viewport-refactoring 実施時に確認した既存失敗テスト

## 概要

viewport-refactoring の実装後に `npm test -- --runInBand` を実行したところ、今回の変更とは独立した既存失敗として `useSimulation.spec.tsx` の 3 件が失敗した。

## 失敗内容

- `circuitInput が変更されると新しいシミュレータが生成される`
  - 期待: `factory.createdSimulators` の長さが 2
  - 実際: 1
- `circuitInput が変更されると status が stopped にリセットされる`
  - 期待: `status === 'stopped'`
  - 実際: `status === 'running'`
- `circuitInput 変更後に reset() を呼ぶと新しい回路でシミュレータが生成される`
  - 期待: `factory.createdSimulators` の長さが 2
  - 実際: 1

## 切り分け

- 今回の変更範囲は viewport 管理、GridView、useGridDrag、geometry utility に限定されている
- 失敗箇所は `src/tests/web/useSimulation.spec.tsx` に集中しており、ビューポート関連コードの参照はない
- したがって、この失敗は既存問題として扱い、今回のタスクではテスト自体を変更しない

## 次に確認する点

- `useSimulation` が `circuitInput` 変更を検知する条件
- simulator factory の再生成タイミング
- `status` のリセットが `circuitInput` 更新経路で呼ばれているか