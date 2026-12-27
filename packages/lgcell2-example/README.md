# lgcell2-example

webui に同梱するサンプルの回路 JSON。ファイルメニューの「サンプルを開く…」の一覧に出る。

## 出どころ

- [lgcell2-core](https://github.com/buyoh/lgcell2-core) の `resources/tests/simulation/example/<id>/` を写したもの
- 写した core の版: `3706e18`（リポジトリ直下の README.md の「対応する core の版」と同じ）
- `<id>/circuit.json` は回路 JSON（スキーマ v2）、`<id>/check.json` は core の CLI のシナリオ。webui は `check.json` を使わない（出どころと揃えて残す）
- ファイルは手を加えずに置く（`.prettierignore` と ESLint の ignores で対象から外している）

## 構成

```
packages/lgcell2-example/
├── package.json   # npm workspaces のパッケージ（webui はパッケージ名で import しない）
├── index.json     # 目録（一覧の順・題名・説明）
└── <id>/
    ├── circuit.json
    └── check.json
```

- webui は `src/web/services/sample-sources.ts` がルートからのパス（`/packages/lgcell2-example/*/circuit.json`）で取り込む。目録と読み込み関数の表は固定名のチャンク `assets/sample-index.js` に、各サンプルの本体はサンプルごとのハッシュ付きチャンクになる（メインのバンドルには入らない）

## 目録（`index.json`）

```json
{
  "samples": [
    { "id": "half_adder", "title": "半加算器", "description": "2 つの入力の和と桁上がりを出す" }
  ]
}
```

- `id` はディレクトリ名。配列の順が一覧の表示順
- 目録の `id` とディレクトリ（`<id>/circuit.json`）は過不足なく一致させる（`npm test` の `sample-catalog-impl.spec.ts` が検査する）

## 更新手順

```bash
# lgcell2-core を隣に clone している前提（../lgcell2-core）
cd ../lgcell2-core
git checkout <版>
cd ../lgcell2-webui
rsync -a --exclude='package.json' --exclude='index.json' --exclude='README.md' \
  ../lgcell2-core/resources/tests/simulation/example/ packages/lgcell2-example/
```

- サンプルを足した・消したときは `index.json` を合わせ、上の「写した core の版」を更新する
- `npm run test:all` を実行する。`test:real` は実際の WASM で、全サンプルが受理され、問題がないことを確かめる
