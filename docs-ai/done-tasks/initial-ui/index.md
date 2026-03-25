# 初期UI実装

## ステータス

**実装完了**

- [x] 型定義 `src/web/types/circuit.ts`
- [x] 回路パーサー `src/web/services/circuitParser.ts`
- [x] シミュレーションサービス `src/web/services/simulationService.ts`
- [x] Wasm ファクトリ `src/web/services/wasmSimulatorFactory.ts`
- [x] Jotai Store `src/web/stores/circuitAtom.ts`
- [x] フック `src/web/hooks/useSimulation.ts`
- [x] コンポーネント: GridView, Toolbar, ExecutionPanel
- [x] コンテナ `src/web/containers/CircuitContainer.tsx`
- [x] ページ更新 `src/web/pages/index.tsx`
- [x] テスト追加（circuitParser / simulationService / useSimulation）

## 概要

カウンターアプリを置き換え、lgcell2 の回路エディタ／シミュレータの初期UIを構築する。`default-circuit.json` を読み込み、グリッドベースの回路をSVGで表示し、シミュレーション実行を可能にする。

## ゴール

- 回路データ（JSON）を読み込み、グリッド上にSVGで回路を描画する
- ツールバー（Wire選択UI）を表示する（機能は未実装）
- 実行パネル（開始・一時停止・リセット）でシミュレーションを制御する
- 編集機能は実装しない

## 現状

- カウンターアプリがテンプレートとして存在（Counter系コンポーネント・テスト）
- lgcell2-core の wasm ライブラリが `src/web/libs/lgcell2-core/` に配置済み
- `default-circuit.json` が `src/web/resources/` に配置済み

## サブドキュメント

| ドキュメント | 内容 |
|---|---|
| [data-model.md](data-model.md) | TypeScript型定義、回路データのパース |
| [components.md](components.md) | コンポーネント設計（GridView, Toolbar, ExecutionPanel） |
| [simulation.md](simulation.md) | Wasm統合、シミュレーション制御、状態管理 |

## ファイル構成計画

### 新規作成

```
src/web/
├── types/
│   └── circuit.ts              # 回路関連の型定義
├── components/
│   ├── GridView.tsx             # SVGグリッド描画
│   ├── Toolbar.tsx              # ツールバー（Wire選択）
│   ├── ExecutionPanel.tsx       # 実行パネル（開始/一時停止/リセット）
│   └── styles/
│       ├── gridView.scss
│       ├── toolbar.scss
│       └── executionPanel.scss
├── containers/
│   └── CircuitContainer.tsx     # 回路エディタのメインコンテナ
├── hooks/
│   └── useSimulation.ts         # シミュレーション制御カスタムフック
├── services/
│   └── simulationService.ts     # Wasm統合サービス
└── stores/
    └── circuitAtom.ts           # Jotai atoms（回路・シミュレーション状態）
```

### 変更

```
src/web/
├── pages/
│   └── index.tsx                # カウンター → 回路エディタに置換
└── components/
    └── styles/
        └── default.scss         # レイアウト更新
```

### 削除対象（カウンター関連）

カウンター関連のコンポーネント・テストは不要になるが、削除は別タスクとする。

## 制約・注意事項

- wasm API は `WasmSimulator` クラスによるステートフルなシミュレーションを提供する。`run(1)` で1tickずつインクリメンタルに実行可能
- ジェネレーター機能（`WasmGeneratorInput`）は今回の初期実装では使用しない
- セルサイズは固定（将来的に変更可能にする設計を意識）
- 編集機能は実装しない。UIの構造のみ用意する
- テストの追加は別タスクとする
