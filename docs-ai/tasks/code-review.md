# コードレビュー指摘事項

レビュー対象: ソースコード、テストコード、設定ファイル全体

---

## 1. `useSimulation` — `start()` で重複インターバルが発生する

- **重要度**: high
- **違反ルール**: 一般的なバグ防止原則（リソースリーク）
- **問題の説明**:
  `start()` は `setInterval` を呼び出して `intervalRef.current` に格納するが、既存のインターバルがあるかどうかを確認しない。`start()` が複数回呼ばれた場合（例: ボタンの連打、UI操作の競合）、古いインターバルがクリアされず複数のタイマーが同時に動作する。これにより：
  - `simulatorRef.current.run(1)` が1 tick あたり複数回呼ばれる
  - インターバルが残り続けるメモリリーク
  - `pause()` が最後の1つしかクリアしない
- **対象ファイル**: `src/web/hooks/useSimulation.ts`
- **解決策**:
  - A) `start()` 冒頭で `intervalRef.current !== null` なら `return` する（影響範囲: `useSimulation.ts` のみ）
  - B) `start()` 冒頭で既存のインターバルを `clearInterval` してから新規作成する（影響範囲: `useSimulation.ts` のみ）
  - A が既に `disabled={isRunning}` で UI 側でも制御されているため、ガード条件として適切

---

## 2. `useSimulation` — `circuitInputRef`/`factoryRef` がプロパティ変更に追従しない

- **重要度**: high
- **違反ルール**: 一般的な React hooks 設計原則（ref の同期）
- **問題の説明**:
  `circuitInputRef` と `factoryRef` は `useRef(circuitInput)` で初期化されるが、引数が変更されても `.current` は更新されない。結果として：
  - 親コンポーネントが `circuitInput` を変更しても `reset()` は古い入力データで新しいシミュレータを作成する
  - 将来的に回路編集機能を実装した際にバグとなる
- **対象ファイル**: `src/web/hooks/useSimulation.ts`
- **解決策**:
  - A) `useEffect` 内で ref を最新値に同期する（影響範囲: `useSimulation.ts` のみ）
    ```ts
    useEffect(() => { circuitInputRef.current = circuitInput; }, [circuitInput]);
    useEffect(() => { factoryRef.current = simulatorFactory; }, [simulatorFactory]);
    ```
  - B) ref を廃止し、`useCallback` の依存配列に `circuitInput`/`simulatorFactory` を含める（影響範囲: `useSimulation.ts` + テスト）

---

## 3. `package.json` の `name` が "counter-app" のまま ✅ 対応済み

- **重要度**: medium
- **違反ルール**: プロジェクト設定の正確性
- **問題の説明**:
  `package.json` の `name` フィールドが旧プロジェクト名 `"counter-app"` のまま残っている。npm パッケージ名やログ出力等に影響する可能性がある。
- **対象ファイル**: `package.json`
- **解決策**:
  - `"name": "lgcell2-webui"` に変更（影響範囲: `package.json` のみ）
- **対応**: `"name": "lgcell2-webui"` に修正

---

## 4. モジュールごとの Unit テストが不足している

- **重要度**: medium
- **違反ルール**: `copilot-instructions.md` — 「Unit テストはモジュールごとに作成」
- **問題の説明**:
  以下のモジュールに対応する Unit テストが存在しない：
  - `src/web/services/wasmSimulatorFactory.ts` — WASM 依存のため Unit-Real テストが必要
  - `src/web/stores/circuitAtom.ts` — Jotai atom のテスト
- **対象ファイル**: `src/tests/web/` 配下
- **解決策**:
  - `circuitAtom.ts` は `parseCircuit` の薄いラッパーなので、atom の初期値と派生値のテストを作成（影響範囲: テストファイル追加のみ）
  - `wasmSimulatorFactory.ts` は WASM に依存するため、Unit-Real テストとして分離するか、インターフェースの契約テスト程度にとどめる（影響範囲: テストファイル追加のみ）

---

## 5. `index.html` の `title` が "maisandbox" のまま ✅ 対応済み

- **重要度**: low
- **違反ルール**: プロジェクト設定の正確性
- **問題の説明**:
  `<title>` が "maisandbox" になっており、プロジェクト名と一致しない。
- **対象ファイル**: `index.html`
- **解決策**:
  - `<title>LGCELL2</title>` に変更（影響範囲: `index.html` のみ）
- **対応**: `<title>LGCELL2</title>` に修正

---

## 6. `circuitContainer.scss` の配置場所がディレクトリ構造と不整合

- **重要度**: low
- **違反ルール**: ディレクトリ構造ルール（`components/` vs `containers/`）
- **問題の説明**:
  `CircuitContainer` は `src/web/containers/` に配置されているが、そのスタイルは `src/web/components/styles/circuitContainer.scss` にある。`copilot-instructions.md` のディレクトリ構造では `components/` と `containers/` は明確に分離されている。
- **対象ファイル**: `src/web/components/styles/circuitContainer.scss`
- **解決策**:
  - A) `src/web/containers/styles/circuitContainer.scss` に移動し、`CircuitContainer.tsx` の import パスを更新（影響範囲: 2ファイル）
  - B) スタイルを `src/web/styles/` に集約する方針に変更（影響範囲: 全スタイルファイルと import パス）

---

## 7. `eslint.config.mjs` が `src/web/libs/` を無視していない

- **重要度**: low
- **違反ルール**: 一般的な設定原則（生成コードの lint 除外）
- **問題の説明**:
  `src/web/libs/lgcell2-core/` 内の `.js`/`.d.ts` ファイルは wasm-bindgen による自動生成コードだが、eslint の `ignores` に含まれていない。ファイル内に `/* eslint-disable */` コメントがあるため実害は少ないが、明示的な除外が望ましい。
- **対象ファイル**: `eslint.config.mjs`
- **解決策**:
  - `ignores` 配列に `'src/web/libs/'` を追加（影響範囲: `eslint.config.mjs` のみ）
