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
# 依存関係のインストール（npm workspaces を使うため npm を使う）
npm install

# 開発サーバー起動
npm run dev

# テスト実行
npm test

# ビルド
npm run build
```

## lgcell2-core の生成物

[lgcell2-core](https://github.com/buyoh/lgcell2-core) を wasm-pack でビルドした生成物は、npm workspaces のパッケージ `packages/lgcell2-core/` に置き、webui からはパッケージ名 `lgcell2-core` で import する。依存は `file:packages/lgcell2-core` で指定しているため、`npm install` は常にこのディレクトリを `node_modules/lgcell2-core` にリンクし、レジストリからは取得しない。生成物（`lgcell2_core.js`・`lgcell2_core_bg.js`・`lgcell2_core_bg.wasm`・`*.d.ts`）は gitignore 済みで、`package.json` だけを追跡する。clone 後や core を更新したときに次の手順で用意する。

- 対応する core の版: `880ada1`（回路 JSON スキーマ v2 と UI コンポーネント。コンソールライトの形（`shape`: `circle` / `rect`）。ワイヤのキーと極性は 1 文字（`s` / `d` / `k`、`"p"` / `"n"`）。webui のデータモデルは core の `CircuitJson` をそのまま使う）
- core を更新したときは、この版の記載も更新する

```bash
# lgcell2-core を隣に clone している前提（../lgcell2-core）
cd ../lgcell2-core
git checkout 880ada1          # 作業ツリーに未コミットの変更がないこと
NO_DEBUG=true ./build-wasm.sh # release ビルドを pkg/ に出力する

cd ../lgcell2-webui
# pkg/・サンプル・仕様書（docs/spec）を写す。古い生成物は消し、packages/lgcell2-core/.gitignore は上書き・削除しない
# （--build を付けると core のビルドも行う。core の場所は引数か LGCELL2_CORE_DIR で変えられる）
tools/pull-copy-core.sh
git diff packages/lgcell2-core/package.json  # name が lgcell2-core のままであることを確かめる
npm install                   # パッケージのリンクと package-lock.json を更新する
```

- 生成物は手を加えずに置く（`.prettierignore` と ESLint の ignores で対象から外している）
- 置いたあと `npm run lint`（型検査を含む）と `npm run test:all` を実行する。`test:real` は実際の WASM で、webui が組み立てた回路を core が受け付けることを確かめる

## サンプル（`packages/lgcell2-example/`）

ファイルメニューの「サンプルを開く…」で開く回路 JSON は、npm workspaces のパッケージ `packages/lgcell2-example/` に置く（lgcell2-core の例の写し。出どころと更新手順はパッケージの README.md）。

- ビルドでは、目録と読み込み関数の表が固定名のチャンク `assets/sample-index.js` に、各サンプルの本体がサンプルごとのハッシュ付きチャンクになる。メインのバンドルにはサンプルが入らず、サンプルだけを更新してもメインのチャンクは変わらない
- `vite.config.ts` のプラグインが、`assets/sample-index.js` があることと、その静的な依存が `preload-helper-*.js` だけであることをビルド時に検査する

### 配信の注意

- `assets/sample-index.js` だけはハッシュのない固定名なので、配信側で毎回の再検証（`Cache-Control: no-cache` など）にする。古い目録がキャッシュに残ると、配布し直して消えた本体のチャンクを参照し、サンプルを読み込めない
- ファイルごとにヘッダーを設定できない配信先（GitHub Pages は一律に約 10 分のキャッシュ）では、更新後しばらく古い目録が返りうる。その間は「サンプルを読み込めませんでした。ページを再読み込みしてください」が出ることがある（時間が経てば回復する）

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
