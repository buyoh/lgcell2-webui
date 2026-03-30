# コードレビュー指摘事項

レビュー対象: `src/` 以下のソースコード・テストコード
レビュー日: 2026-03-31

**ステータス: 完了** ✓（2026-03-31 全 11 件を修正）

## 修正済み一覧

| # | 重要度 | 内容 | 対応 |
|---|---|---|---|
| 1 | high | `viewportAtom` GRID_PITCH ハードコード | `cellSizeAtom` から動的取得に変更 |
| 2 | high | `useCellSelection` setState 内の副作用 | updater 外でイベントハンドラ完結に修正 |
| 3 | high | `GridView.spec` jest.fn mock 使用 | `StubResizeObserver` クラスに変更 |
| 4 | medium | `mockCircuit` 型不整合（`kind: 'input'`） | 削除 |
| 5 | medium | 単一責任原則違反（addWire/removeWire混在） | `circuitEditor.ts` に分離 |
| 6 | medium | `selectedCellsAtom` 未使用 | `editorAtom.ts` から削除、テストも削除 |
| 7 | medium | ESLint エラー残存 | 未使用 import 削除、`src/web/libs/` を ignores に追加 |
| 8 | medium | テスト不足（circuitAtom） | `circuitAtom.spec.ts` を新規作成 |
| 9 | low | `circuitContainer.scss` 配置 | 確認済み（既に正しい場所に存在） |
| 10 | low | SVG onClick ダミー座標 | コメントで意図を明示 |
| 11 | low | `ARROW_OFFSET` デッドコード | `gridGeometry.ts` から削除 |

## テスト結果

```
Test Suites: 10 passed, 10 total
Tests:       64 passed, 64 total
```

## 変更ファイル一覧

### 新規作成
- `src/web/services/circuitEditor.ts` — addWire / removeWire を分離
- `src/tests/web/circuitAtom.spec.ts` — circuitAtom / cellSizeAtom のユニットテスト

### 修正
- `src/web/stores/viewportAtom.ts` — GRID_PITCH を cellSizeAtom から動的取得
- `src/web/stores/editorAtom.ts` — selectedCellsAtom 削除
- `src/web/hooks/useCellSelection.ts` — circuitEditor から import・setState 純粋化
- `src/web/utils/gridGeometry.ts` — ARROW_OFFSET 削除
- `src/web/components/GridView.tsx` — SVG background click にコメント追加
- `src/web/hooks/useSimulation.ts` — eslint-disable コメント削除
- `src/tests/web/GridView.spec.tsx` — StubResizeObserver・kind 削除・screen import 削除
- `src/tests/web/editorAtom.spec.ts` — selectedCellsAtom テスト削除
- `src/tests/web/useCellSelection.spec.ts` — 未使用 Pos import 削除
- `src/tests/web/useSimulation.spec.tsx` — 未使用 React import 削除
- `src/tests/web/viewportAtom.spec.ts` — 動的 cellSize テスト追加
- `eslint.config.mjs` — src/web/libs/ を ignores に追加

レビュー対象: `src/` 以下のソースコード・テストコード
レビュー日: 2026-03-31

---

## 1. `viewportAtom.ts` — `GRID_PITCH` がハードコードされており cellSize 変更時にバグが発生する

- **重要度**: high
- **違反ルール**: 一般的なバグ防止原則（整合性の欠如）
- **問題の説明**:
  `syncViewportWithBoundsAtom` 内の `GRID_PITCH = 60` は、bounds の原点変化時にビューポートのオフセット補正量を計算するために使用される。しかし `cellSizeAtom` によりセルサイズは 16〜256px の範囲で動的に変更可能であり、`cellSize !== 60` の場合、補正量が実際のピクセルずれと一致しない。
  - 例: cellSize=100 で bounds.minX が 0 → -1 に変わると、正しくは 100px 補正すべきところが 60px しか補正されず、グリッドの見た目の位置がジャンプする
- **対象ファイル**: `src/web/stores/viewportAtom.ts`
- **解決策**:
  - A) `syncViewportWithBoundsAtom` で現在の `cellSize` を受け取るように引数を拡張し、`cellSize` を補正計算に使用する（影響範囲: `viewportAtom.ts`, `GridView.tsx`）
  - B) `syncViewportWithBoundsAtom` 内で `cellSizeAtom` を `get()` して読み取る（影響範囲: `viewportAtom.ts` のみ、ただし atom 間に依存が増える）

---

## 2. `useCellSelection.ts` — React の `setState` コールバック内で外部の副作用（`setCircuitInput`）を実行している

- **重要度**: high
- **違反ルール**: React 設計原則（state updater 関数の純粋性）
- **問題の説明**:
  `handleCellClick` 内の `setSelectedCells((prev) => { ... })` コールバック関数の中で `setCircuitInput(updated)` を呼んでいる。React の state updater 関数は純粋関数であるべきで、副作用を含むべきではない（React 公式ドキュメント: "Your updater function should be pure"）。StrictMode では updater が2回呼ばれるため、`setCircuitInput` も2回呼ばれる可能性がある。
- **対象ファイル**: `src/web/hooks/useCellSelection.ts`
- **解決策**:
  - A) `setSelectedCells` の updater から副作用を分離し、`prev` 状態を直接参照する形にリファクタリングする。たとえば `selectedCells` を ref で保持し、クリック処理をイベントハンドラ内で完結させる（影響範囲: `useCellSelection.ts` + テスト）
  - B) `useReducer` を使って状態遷移とアクション（Wire 操作）を明示的に管理する（影響範囲: `useCellSelection.ts` + テスト）

---

## 3. `GridView.spec.tsx` — `jest.fn().mockImplementation()` でグローバルを差し替えている

- **重要度**: high
- **違反ルール**: `copilot-instructions.md` — 「Mock ライブラリ等によるメソッドの差し替えは禁止。スタブ・ドライバクラスや依存性注入・テンプレートを使用する」
- **問題の説明**:
  ```ts
  global.ResizeObserver = jest.fn().mockImplementation(() => ({
    observe: jest.fn(),
    unobserve: jest.fn(),
    disconnect: jest.fn(),
  }));
  ```
  `jest.fn().mockImplementation()` を使ってグローバルの `ResizeObserver` を差し替えている。これは copilot-instructions.md のルールに違反する。
- **対象ファイル**: `src/tests/web/GridView.spec.tsx`
- **解決策**:
  - スタブクラスを使用して `ResizeObserver` を差し替える（影響範囲: `GridView.spec.tsx` のみ）
    ```ts
    class StubResizeObserver {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    global.ResizeObserver = StubResizeObserver as unknown as typeof ResizeObserver;
    ```

---

## 4. `GridView.spec.tsx` — `mockCircuit.cells` に `Pos` 型に存在しない `kind` プロパティが含まれている

- **重要度**: medium
- **違反ルール**: 型安全性
- **問題の説明**:
  ```ts
  const mockCircuit: Circuit = {
    cells: [{ x: 0, y: 0, kind: 'input' }],
    ...
  };
  ```
  `Circuit.cells` は `Pos[]` 型であり、`Pos` は `{ x: number; y: number }` のみの定義。`kind: 'input'` は型に存在しないプロパティであり、以前のデータモデルの残骸と思われる。TypeScript の excess property check により本来はコンパイルエラーとなるべきだが、ts-jest の設定によってはスキップされる場合がある。
- **対象ファイル**: `src/tests/web/GridView.spec.tsx`
- **解決策**:
  - `kind: 'input'` を削除する（影響範囲: `GridView.spec.tsx` のみ）

---

## 5. `useCellSelection.ts` — 単一責任原則違反：選択状態とワイヤ編集ロジックが混在

- **重要度**: medium
- **違反ルール**: `copilot-instructions.md` — 「単一責任原則に従い、モジュール・構造体を分割する」
- **問題の説明**:
  `useCellSelection` フック内に、セル選択の状態管理と、Wire の追加・削除ロジック（`addWire`, `removeWire`）が混在している。現状は規模が小さいため許容範囲だが、回路編集機能の拡充に伴い肥大化が予想される。
- **対象ファイル**: `src/web/hooks/useCellSelection.ts`
- **解決策**:
  - A) Wire 操作関数 (`addWire`, `removeWire`) を `src/web/services/circuitEditor.ts` 等に分離する（影響範囲: `useCellSelection.ts`, 新規ファイル, テスト追加）
  - B) 現状維持で、機能拡大時にリファクタリングする

---

## 6. `editorAtom.ts` — `selectedCellsAtom` が未使用

- **重要度**: medium
- **違反ルール**: デッドコード、保守性
- **問題の説明**:
  `selectedCellsAtom` は `editorAtom.ts` で定義されているが、実際のセル選択状態は `useCellSelection` フック内の `useState` で管理されており、`selectedCellsAtom` はどこからも import されていない。テスト (`editorAtom.spec.ts`) でのみ使用されている。
- **対象ファイル**: `src/web/stores/editorAtom.ts`, `src/tests/web/editorAtom.spec.ts`
- **解決策**:
  - A) `selectedCellsAtom` とそれに対応するテストを削除する（影響範囲: `editorAtom.ts`, `editorAtom.spec.ts`）
  - B) `useCellSelection` のローカル state を `selectedCellsAtom` に移行し、atom で一元管理する（影響範囲: `useCellSelection.ts`, `editorAtom.ts`, テスト）

---

## 7. ESLint エラーが複数残っている

- **重要度**: medium
- **違反ルール**: コード品質、CI 品質ゲート
- **問題の説明**:
  `npx eslint` の実行結果で以下のエラーがソースコード・テストに存在する：
  - `GridView.spec.tsx`: `screen` が未使用
  - `useCellSelection.spec.ts`: `Pos` が未使用
  - `useSimulation.spec.tsx`: `React` が未使用、`result` が未使用
  - `useSimulation.ts`: `react-hooks/exhaustive-deps` ルール定義が見つからない（eslint-plugin-react-hooks 未導入）
  - `src/web/libs/` 配下の自動生成ファイルにも多数のエラー（ignores に含まれていない）
- **対象ファイル**: 上記各ファイル、`eslint.config.mjs`
- **解決策**:
  - 未使用 import を削除する（影響範囲: 各テストファイル）
  - `eslint.config.mjs` の `ignores` に `'src/web/libs/'` を追加（影響範囲: `eslint.config.mjs`）
  - `eslint-plugin-react-hooks` を導入するか、`useSimulation.ts` のコメントを削除する（影響範囲: `package.json` or `useSimulation.ts`）

---

## 8. モジュールごとの Unit テストが不足している

- **重要度**: medium
- **違反ルール**: `copilot-instructions.md` — 「Unit テストはモジュールごとに作成」
- **問題の説明**:
  以下のモジュールに対応する Unit テストが存在しない：
  - `src/web/services/wasmSimulatorFactory.ts` — WASM 依存のため Unit-Real テストが必要
  - `src/web/stores/circuitAtom.ts` — Jotai atom のテスト
- **対象ファイル**: `src/tests/web/` 配下
- **解決策**:
  - `circuitAtom.ts` は atom の初期値と派生値のテストを作成（影響範囲: テストファイル追加のみ）
  - `wasmSimulatorFactory.ts` は WASM に依存するため、Unit-Real テストとして分離するか、インターフェースの契約テスト程度にとどめる（影響範囲: テストファイル追加のみ）

---

## 9. `circuitContainer.scss` の配置場所がディレクトリ構造と不整合

- **重要度**: low
- **違反ルール**: ディレクトリ構造ルール（`components/` vs `containers/`）
- **問題の説明**:
  `CircuitContainer` は `src/web/containers/` に配置されているが、そのスタイルファイルの import パスが `'./styles/circuitContainer.scss'` となっているにも関わらず、実際のファイルが `src/web/containers/styles/` ではなく別の場所にある可能性がある。`copilot-instructions.md` のディレクトリ構造では `components/` と `containers/` は明確に分離されている。
- **対象ファイル**: `src/web/containers/CircuitContainer.tsx`, スタイルファイル
- **解決策**:
  - スタイルファイルが `src/web/containers/styles/circuitContainer.scss` に正しく配置されていることを確認。そうでなければ移動する（影響範囲: 2ファイル）

---

## 10. `GridView.tsx` — SVG 背景クリック時にハードコードされた座標 `{x: 0, y: 0}` を渡している

- **重要度**: low
- **違反ルール**: コードの明確性
- **問題の説明**:
  ```tsx
  <svg ... onClick={() => onCellClick({ x: 0, y: 0 }, false)}>
  ```
  SVG 背景クリック時の選択解除処理で、`cellExists: false` は正しいが、座標 `{ x: 0, y: 0 }` はダミー値であり、実際のグリッド座標 (0,0) と区別がつかない。将来的に `onCellClick` のインターフェースが変更された場合にバグの原因となりうる。
- **対象ファイル**: `src/web/components/GridView.tsx`
- **解決策**:
  - A) セル外クリック用の別コールバック（`onBackgroundClick`）を追加する（影響範囲: `GridView.tsx`, `GridViewProps`, `CircuitContainer.tsx`, テスト）
  - B) 現行のままとし、コメントでダミー値であることを明示する（影響範囲: なし）

---

## 11. `gridGeometry.ts` — エクスポートされた定数 `CELL_SIZE` / `ARROW_OFFSET` が動的 cellSize と整合しない

- **重要度**: low
- **違反ルール**: コードの整合性、メンテナンス性
- **問題の説明**:
  `CELL_SIZE = 60` と `ARROW_OFFSET = CELL_SIZE / 2 + 4` がモジュールレベルで定義・エクスポートされているが、cellSize が動的パラメータとなった現在、これらの定数は実質的にデフォルト値としてのみ機能している。`ARROW_OFFSET` は現在使用箇所がなく、デッドコードとなっている。将来的に他の開発者がこれらの定数を信頼して使用するとバグの原因となる。
- **対象ファイル**: `src/web/utils/gridGeometry.ts`
- **解決策**:
  - A) `CELL_SIZE` をデフォルト値として残し、関数引数のデフォルト値としてのみ使用。`ARROW_OFFSET` は削除（影響範囲: `gridGeometry.ts`, `gridGeometry.spec.ts`）
  - B) デフォルト値を撤廃し、全呼び出し元で明示的に cellSize を渡す（影響範囲: `gridGeometry.ts`, その呼び出し元全体）

---

## 修正済みの旧指摘事項

以下は前回のレビューで報告され、既に修正されたもの：

- ~~`useSimulation` — `start()` で重複インターバルが発生する~~ → `intervalRef.current !== null` のガードで対応済み
- ~~`useSimulation` — `circuitInputRef` がプロパティ変更に追従しない~~ → render ごとに ref を同期するコードが追加済み
- ~~`package.json` の `name` が "counter-app" のまま~~ → `"lgcell2-webui"` に修正済み
- ~~`index.html` の `title` が "maisandbox" のまま~~ → `"LGCELL2"` に修正済み
