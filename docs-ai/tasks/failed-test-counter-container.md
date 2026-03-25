# CounterContainer テスト失敗の調査

## 概要

`src/tests/web/CounterContainer.spec.tsx` の 1 件のテストが失敗している。
今回の初期UI実装（initial-ui タスク）とは無関係のバグ。

## 失敗テスト

```
CounterContainer › -1ボタンをクリックすると値が減少する
```

## 原因

`getByText('-1')` がデクリメント後に以下の **2つの要素** にマッチするため `TestingLibraryElementError` が発生する。

- カウンター表示の `<span class="counter-value">-1</span>`
- デクリメントボタンの `<button>-1</button>`

テストコード（`CounterContainer.spec.tsx` の 45〜52 行）:
```typescript
it('-1ボタンをクリックすると値が減少する', () => {
  renderWithProvider(<CounterContainer />);
  const decrementButton = screen.getByText('-1');

  fireEvent.click(decrementButton);

  // ↓ ここで -1 がカウンター値とボタンの両方にマッチして多重ヒットエラー
  expect(screen.getByText('-1')).toBeInTheDocument();
});
```

## 修正方針

この失敗は今回の実装変更と無関係であるため、現タスクでは修正しない。
別タスクで Counter 系コンポーネント・テストの整理時に以下の修正を行う:

- `getByText('-1')` → `screen.getByRole('spinbutton')` or `within(container).getByText(...)` などで一意に特定する
- または表示テキストを変更して数値表示とボタンテキストが衝突しないようにする
