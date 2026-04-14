# テスト失敗修正: jsdom 環境で crypto.randomUUID が未定義

## ステータス

**未着手**

- [ ] setupTests.ts に crypto.randomUUID のポリフィルを追加
- [ ] 全テスト（20スイート）が PASS することを確認

## 概要

### 問題

20 テストスイート中 7 件が同一エラーで起動時にクラッシュし、テストが実行されない。

```
TypeError: crypto.randomUUID is not a function
```

**失敗しているテストスイート:**

1. `src/tests/web/viewportAtom.spec.ts`
2. `src/tests/web/useSimulation.spec.tsx`
3. `src/tests/web/useGridZoom.spec.tsx`
4. `src/tests/web/useGridDrag.spec.tsx`
5. `src/tests/web/panelAtom.spec.ts`
6. `src/tests/web/circuitAtom.spec.ts`
7. `src/tests/web/GridView.spec.tsx`

### 原因

`src/web/stores/panelAtom.ts` の `createDefaultPanel()` 関数がモジュール読み込み時（トップレベル）に `crypto.randomUUID()` を呼び出す。

```typescript
// panelAtom.ts:8
idGenerator: () => string = () => crypto.randomUUID()
// panelAtom.ts:46 — モジュール読み込み時に実行
const initialPanel = createDefaultPanel();
```

Jest のテスト環境は `jsdom` に設定されているが（`jest.config.js`）、jsdom の `crypto` オブジェクトは `getRandomValues` のみを提供し、`randomUUID` メソッドが存在しない。

Node.js 自体は `crypto.randomUUID` をサポートしている（v19+）が、jsdom 環境ではグローバルの `crypto` が jsdom 独自の不完全な実装に差し替えられるため、Node.js ネイティブの `crypto.randomUUID` が利用できなくなる。

`panelAtom.ts` をインポートチェーンに含む全テストスイートで、モジュール読み込み時点でエラーが発生する。

### 影響範囲

`panelAtom` → `circuitAtom` → `viewportAtom` というインポートチェーンを経由するため、以下のモジュールを直接・間接にインポートするテストが全て影響を受ける:

- `panelAtom`
- `circuitAtom`
- `viewportAtom`
- `useGridDrag`（viewportAtom をインポート）
- `useGridZoom`（circuitAtom をインポート）
- `useSimulation`（circuitAtom をインポート）
- `GridView`（useGridDrag をインポート）

## 修正方針

`src/tests/setupTests.ts`（Jest の `setupFilesAfterSetup` でテスト実行前に読み込まれる）に `crypto.randomUUID` のポリフィルを追加する。

```typescript
// setupTests.ts に追加
if (typeof crypto.randomUUID !== 'function') {
  Object.defineProperty(crypto, 'randomUUID', {
    value: () => {
      // Node.js の crypto モジュールから randomUUID を取得して呼び出す
      const { randomUUID } = require('node:crypto');
      return randomUUID();
    },
  });
}
```

### 方針選定理由

- **setupTests.ts でのポリフィル**: 全テストに一律適用でき、個別テストへの変更が不要。既存の `setupTests.ts` は `setupFilesAfterSetup` に設定済み
- **panelAtom.ts 側の修正は不要**: `crypto.randomUUID` はブラウザ標準 API であり、プロダクションコード側で回避策を入れるべきではない。テスト環境の不備をテスト設定で補う
