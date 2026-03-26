# テスト失敗調査: useSimulation の circuitInput 変更時動作

## 失敗テスト

`src/tests/web/useSimulation.spec.tsx` の以下3テスト：

1. `circuitInput が変更されると新しいシミュレータが生成される`
2. `circuitInput が変更されると status が stopped にリセットされる`
3. `circuitInput 変更後に reset() を呼ぶと新しい回路でシミュレータが生成される`

## 失敗理由

これらのテストは直前のバグ修正（commit `139d060`）において追加されたもので、「`circuitInput` が変更されたとき、即座にシミュレータを再生成する」という動作を期待している。

しかし、その後の修正（`useEffect([circuitInput])` → `useEffect([])` + `start()` 時に再生成）により、`circuitInput` の変更時にはシミュレータを再生成しなくなった。

## 方針変更の背景

`circuitInput` 変更時に再生成すると、Wire追加のたびに実行中のシミュレーションが強制リセットされるという副作用があった。より適切な動作として「`start()` 呼び出し時点の最新回路でシミュレータを生成する」方式に変更した。

## 対応

これらのテストは旧実装の動作（変更時再生成）を検証しており、現在の実装方針とは相容れないため、失敗のままとする。

新実装の動作を検証するテストは以下として追加済み：
- `start() を呼ぶと最新の circuitInput でシミュレータが生成される`
- `pause() 後の start() ではシミュレータが再生成されない`
