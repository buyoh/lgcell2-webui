# lgcell2-webui

LGCELL は、論理回路を抽象化したグリッドベースの回路エディタ／シミュレータである。セル（ノード）とワイヤ（辺）による有向グラフとして回路を表現する。

Rustで実装され、エミュレーション関連のロジックの実装を行う `lgcell2-core`, HTML 上で動作する `lgcell2-webui` 2つのリポジトリから構成され、このリポジトリは `lgcell2-webui` である。

## 技術スタック

- **フロントエンド**: React 18 + TypeScript + Vite
- **状態管理**: Jotai
- **バックエンド**: Node.js + Express + Socket.IO
- **スタイル**: SCSS

## 機能

- サーバーで管理される1つのカウンター
- 複数のクライアント間でリアルタイム共有
- +1 / -1 / リセットの操作

## 開発

```bash
# 依存関係のインストール
yarn install

# 開発サーバー起動
yarn dev

# テスト実行
yarn test

# ビルド
yarn build
```

## lgcell2-core の生成物

`src/web/libs/lgcell2-core/` には、[lgcell2-core](https://github.com/buyoh/lgcell2-core) を wasm-pack でビルドした生成物（`lgcell2_core.js`・`lgcell2_core_bg.js`・`lgcell2_core_bg.wasm`・`*.d.ts`）を置く。gitignore 済みのため、clone 後や core を更新したときに次の手順で用意する。

- 対応する core の版: `cde7c7d`（回路 JSON スキーマ v2。webui のデータモデルは core の `CircuitJson` をそのまま使う）
- core を更新したときは、この版の記載も更新する

```bash
# lgcell2-core を隣に clone している前提（../lgcell2-core）
cd ../lgcell2-core
git checkout cde7c7d          # 作業ツリーに未コミットの変更がないこと
NO_DEBUG=true ./build-wasm.sh # release ビルドを pkg/ に出力する

cd ../lgcell2-webui
cp ../lgcell2-core/pkg/lgcell2_core.d.ts ../lgcell2-core/pkg/lgcell2_core.js \
   ../lgcell2-core/pkg/lgcell2_core_bg.js ../lgcell2-core/pkg/lgcell2_core_bg.wasm \
   ../lgcell2-core/pkg/lgcell2_core_bg.wasm.d.ts src/web/libs/lgcell2-core/
```

- 生成物は手を加えずに置く（`.prettierignore` で整形の対象から外している）
- 置いたあと `npm run lint`（型検査を含む）と `npm run test:all` を実行する。`test:real` は実際の WASM で、webui が組み立てた回路を core が受け付けることを確かめる

## ディレクトリ構造

```
src/
├── app/                # サーバーサイド
│   ├── Services/       # ビジネスロジック
│   └── Web/            # Express関連
├── interfaces/         # 共通型定義
├── tests/              # テストコード
└── web/                # クライアントサイド
    ├── components/     # UIコンポーネント
    ├── containers/     # 状態を持つコンポーネント
    ├── hooks/          # カスタムフック
    ├── pages/          # ページコンポーネント
    └── stores/         # Jotai atoms
```
