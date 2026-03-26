# useSimulation テスト修正: 旧仕様テストの更新

## ステータス

**完了**

- [x] 失敗テスト3件を現在の実装仕様に合わせて修正

## 概要

### 問題

`src/tests/web/useSimulation.spec.tsx` の以下3テストが失敗している：

1. `circuitInput が変更されると新しいシミュレータが生成される`
2. `circuitInput が変更されると status が stopped にリセットされる`
3. `circuitInput 変更後に reset() を呼ぶと新しい回路でシミュレータが生成される`

### 原因

これらのテストは旧実装（commit `139d060`）の動作を検証している。旧実装では `useEffect([circuitInput])` により `circuitInput` 変更時に即座にシミュレータを再生成していた。

その後、Wire追加のたびに実行中のシミュレーションが強制リセットされる副作用を解消するため、「`start()` 呼び出し時点の最新回路でシミュレータを生成する」方式に変更された（`useEffect([])` + `start()` 時に再生成）。

テストは旧仕様のまま残っているため、現在の実装と矛盾して失敗している。

### 現在の実装仕様

- `circuitInput` が変更されてもシミュレータは即座に再生成 **しない**
- `start()` を stopped 状態から呼び出したとき、最新の `circuitInput` でシミュレータを再生成する
- `pause()` → `start()` の再開時はシミュレータを再生成しない
- `reset()` は常に最新の `circuitInput` でシミュレータを再生成する

## 修正方針

3件の失敗テストを、現在の実装仕様に合致するよう書き換える。新しいテストは旧テストを置き換える形で、`circuitInput` 変更時に「再生成されない」「ステータスが維持される」ことを検証する。

### テスト1: `circuitInput が変更されると新しいシミュレータが生成される`

**現在の期待（旧仕様）**: `rerender({ input: newInput })` 後に `factory.createdSimulators.length === 2`

**修正後の期待（新仕様）**: `rerender({ input: newInput })` 後も `factory.createdSimulators.length === 1`（変更だけではシミュレータは再生成されない）

テスト名を `circuitInput が変更されてもシミュレータは再生成されない` に変更。

### テスト2: `circuitInput が変更されると status が stopped にリセットされる`

**現在の期待（旧仕様）**: `start()` 後に `rerender({ input: newInput })` すると `status === 'stopped'`

**修正後の期待（新仕様）**: `start()` 後に `rerender({ input: newInput })` しても `status === 'running'`（実行中のシミュレーションは中断されない）

テスト名を `circuitInput が変更されても実行中の status は維持される` に変更。

### テスト3: `circuitInput 変更後に reset() を呼ぶと新しい回路でシミュレータが生成される`

**現在の期待（旧仕様）**: `rerender({ input: newInput })` 時点で `factory.createdSimulators.length === 2`

**修正後の期待（新仕様）**: `rerender({ input: newInput })` 時点では `length === 1`、`reset()` 後に `length === 2` かつ `factory.createdInputs[1]` が `newInput` と一致

テスト名を `circuitInput 変更後に reset() を呼ぶと最新の回路でシミュレータが生成される` に変更。

## 影響範囲

- `src/tests/web/useSimulation.spec.tsx` のみ（テストの修正）
- 実装コード (`src/web/hooks/useSimulation.ts`) への変更は不要

## 実施結果

- `src/tests/web/useSimulation.spec.tsx` の対象3テストを新仕様に合わせて更新
- `npm test -- --runInBand`（実行コマンド: `npx jest --runInBand`）で全テスト成功
	- Test Suites: 8 passed, 8 total
	- Tests: 53 passed, 53 total
