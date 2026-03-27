# Save/Load JSON モーダル

## ステータス

**計画中**

- [ ] `CircuitJsonModal` コンポーネントの作成
- [ ] Toolbar に JSON ボタンを追加
- [ ] CircuitContainer でモーダル状態管理・Load 処理の統合
- [ ] スタイルの追加
- [ ] テスト追加

## 概要

ツールバーに「JSON」ボタンを追加し、クリックするとモーダルを表示する。モーダル内の textarea に現在の回路データ（`WasmCircuitInput`）を整形 JSON として表示し、ユーザが書き換えて「Load」ボタンを押すとその JSON をパースして回路データにロードする。不正な JSON の場合はエラーメッセージを表示する。

## 現状

- 回路データは `circuitInputAtom`（`WasmCircuitInput`）に保持されており、`circuitAtom` が描画用の `Circuit` に派生している
- 現在、回路データのインポート／エクスポート手段は存在しない
- Toolbar にはモード選択ボタンとセルサイズ入力のみ存在する

## 動作仕様

### モーダルの表示

1. ツールバーの「JSON」ボタンをクリックするとモーダルが開く
2. モーダルには現在の `circuitInputAtom` の値を `JSON.stringify(data, null, 2)` で整形した文字列が textarea に表示される

### Load 操作

1. ユーザが textarea 内の JSON を編集し「Load」ボタンをクリックする
2. `JSON.parse` で textarea の内容をパースする
3. パース成功時: `circuitInputAtom` を更新し、モーダルを閉じる
4. パース失敗時: textarea 下部にエラーメッセージを表示し、モーダルは閉じない

### Cancel 操作

- 「Cancel」ボタンをクリックするとモーダルを閉じる（回路データは変更しない）

### バリデーション

- `JSON.parse` のエラーのみ検出する
- `WasmCircuitInput` の構造バリデーションは行わない（シミュレータ側で検出される）

## 変更対象ファイル

### 新規作成

```
src/web/
├── components/
│   └── CircuitJsonModal.tsx       # JSON 表示・編集モーダルコンポーネント
└── components/styles/
    └── circuitJsonModal.scss      # モーダルのスタイル
```

### 変更

```
src/web/
├── components/
│   └── Toolbar.tsx                # 「JSON」ボタンの追加、Props にコールバック追加
├── containers/
│   └── CircuitContainer.tsx       # モーダル open/close 状態管理、Load ハンドラ
└── components/styles/
    └── toolbar.scss               # JSON ボタンのスタイル
```

### テスト

```
src/tests/web/
└── CircuitJsonModal.spec.tsx      # モーダル表示・Load・Cancel・エラー表示のテスト
```

## コンポーネント設計

### `CircuitJsonModal`

```typescript
export interface CircuitJsonModalProps {
  isOpen: boolean;
  initialJson: string;
  onLoad: (json: string) => void;
  onCancel: () => void;
}
```

- `isOpen` が `false` の場合は何もレンダリングしない
- 内部 state として textarea の値（`text`）とエラーメッセージ（`error`）を持つ
- `isOpen` が `true` に切り替わるたびに `initialJson` を textarea にセットする
- 「Load」クリック時: `JSON.parse(text)` を実行し、成功なら `onLoad(text)` を呼ぶ。失敗なら `error` を更新する
- 「Cancel」クリック時: `onCancel()` を呼ぶ
- オーバーレイ（背景の半透明マスク）クリックでも `onCancel()` を呼ぶ

### Toolbar の変更

```typescript
export interface ToolbarProps {
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  cellSize: number;
  onCellSizeChange: (size: number) => void;
  onJsonClick: () => void;  // 追加
}
```

### CircuitContainer の変更

- `useState<boolean>` でモーダルの open/close を管理
- `onJsonClick`: モーダルを開き、`JSON.stringify(circuitInput, null, 2)` を `initialJson` として渡す
- `onLoad`: `JSON.parse(json)` して `setCircuitInput` で更新、モーダルを閉じる

## スタイル設計

### モーダル

- **オーバーレイ**: `position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 1000`
- **ダイアログ**: 画面中央、幅 600px、最大高さ 80vh、白背景、角丸
- **textarea**: 幅 100%、高さ 400px、`font-family: monospace`、リサイズ可
- **ボタン領域**: 右寄せ、Load（プライマリ）と Cancel
- **エラーメッセージ**: 赤色テキスト、textarea 下部

## 制約・注意事項

- `WasmCircuitInput` の型レベルでのバリデーションは行わない。不正なデータが入った場合はシミュレータ初期化時にエラーとして現れる
- モーダル表示中もバックグラウンドのシミュレーションは継続する（特に制御しない）
- モーダルの textarea から JSON をコピーすることで「Save」（エクスポート）相当の操作が可能
