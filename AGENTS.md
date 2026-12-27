# 概要

LGCELL は、論理回路を抽象化したグリッドベースの回路エディタ／シミュレータである。セル（ノード）とワイヤ（辺）による有向グラフとして回路を表現する。

Rustで実装され、エミュレーション関連のロジックの実装を行う `lgcell2-core`, HTML 上で動作する `lgcell2-webui` 2つのリポジトリから構成され、このリポジトリは `lgcell2-webui` である。

## ディレクトリ構造

### ファイル名

原則 kebab-case : `foo-bar.ts`
React コンポーネントは PascalCase : `FooBar.tsx`

ユニットテストは、テスト対象のモジュールと同じディレクトリに配置し、ファイル名は `foo.spec.ts` の形式にする。
結合テスト・機能テストは、各パッケージの `src/tests/` ディレクトリの下に、テスト対象のモジュールと同じディレクトリ構造を持つ形で配置する。ファイル名は `foo.spec.ts` の形式にする。

- 単一のモジュールを入口とするテストは、対象と同じ階層に置く（例: `src/web/containers/FooBar.tsx` → `src/tests/web/containers/FooBar.spec.tsx`）
- 複数のモジュールを組み立てて機能を確認するテストは、`src/tests/web/`（バックエンドのパッケージでは `src/tests/app/`）の直下に機能名で置く（例: `src/tests/app/counter-api.spec.ts`）

### クラス命名

- インターフェース: `FooBar`
- テスト用: `FooBarStub`
- 実装: `FooBarImpl`

この規約はクラスにだけ適用する。関数のファクトリは作るものの名前（`manualClock`、`memoryStorage`、`sameThreadOperator`）にし、テスト用かどうかは置き場所（`./testing`・`./fixtures`）で区別する。

AI 向けのドキュメントは `docs-ai/` ディレクトリに配置される
ファイル削除を行うときは、`rm` `rmdir` コマンドではなく、`.trash/` ディレクトリに移動。

### packages

npm workspaces のパッケージを置く。

- `packages/lgcell2-core/`: lgcell2-core の wasm-pack の生成物。パッケージ名 `lgcell2-core`（入口だけ。サブパスは Real テストのローダーだけが使う）で import する。手を加えない（更新手順は README.md）
- `packages/lgcell2-example/`: サンプルの回路 JSON（lgcell2-core の例の写し。ファイルはすべて git で追跡する）。`src/web/services/sample-sources.ts` がパスで取り込み、目録のチャンク（固定名 `assets/sample-index.js`）になる。目録 `index.json` と各ディレクトリを一致させる（更新手順はパッケージの README.md）

### src

```
src/
├── lib/                # 共通ライブラリ
├── tests/              # テストコード
│   └── web/            # クライアントサイドのテスト
└── web/                # クライアントサイドアプリケーションのコード
    ├── components/     # Reactコンポーネント（関数コンポーネント）
    │   ├── styles/     # 共有スタイル: colors / tokens / mixins / global（色の定義は colors.scss のみ）
    │   └── ui/         # 基本部品（Button, InputText など）
    ├── containers/     # 状態を持つReactコンポーネント
    ├── hooks/          # カスタムフック
    ├── pages/          # ページコンポーネント
    ├── services/       # API通信などのサービス
    ├── stores/         # Jotai atoms
    ├── types/          # 型定義
    └── utils/          # 画面に依存しない計算（グリッド座標など）
```

### スタイル

- コンポーネントのスタイルは、同じディレクトリに同名の CSS Modules（`FooBar.module.scss`）で置く。CSS Modules 内のクラス名は camelCase
- 色は `src/web/components/styles/colors.scss` の semantic 変数だけを参照し、サイズは `tokens.scss` を参照する。他のファイルに色値・サイズの数値リテラルを書かない
  - 同じ値でも用途が違えば、`colors.scss` / `tokens.scss` に別の変数を作る
  - グリッド（回路描画）の色は `$grid-*` を使い、UI の色変数と互いに参照しない
- `button` / `input` / `select` / `textarea` は `src/web/components/ui/` の部品を使い、生の要素を直接書かない
- props からクラスへの変換は `styles[prop]` と直接書かず、対応表（`Record<…, string | undefined>`）で書き、全値が定義済みであることをテストする
- テストでは、要素をクラス名ではなく role / label / aria 属性（SVG は `data-*` 属性）で特定する

## テストについて

以下の4種類のテストから構成される。テストランナーは Vitest（`describe` / `it` / `expect` は `vitest` から import）。
実際にリモートにアクセスしたり、ファイルを作成する機能は、Fake と Real の両方でテストを作成する。

| 分類 | 配置・命名 | 実行 |
| --- | --- | --- |
| Unit-Fake | 実装と同ディレクトリの `*.spec.ts(x)` | `npm test` |
| Unit-Real | 実装と同ディレクトリの `*.real.spec.ts` | `npm run test:real` |
| Feature-Fake | 各パッケージの `src/tests/` 配下の `*.spec.ts(x)` | `npm test` |
| Feature-Real | 各パッケージの `src/tests.real/` 配下の `*.spec.ts` | `npm run test:real` |

`npm run test:all` は Fake と Real の両方を実行する。複数のパッケージにまたがるテストは、最も外側のパッケージ（アプリケーションを構成する `frontend` や `backend`）に置く。

- Unit-Fake test: モジュールごとに作成。実際にリモートにアクセスしたり、ファイルを作成するようなテストの作成は必ずモックを使用
- Feature-Fake test: アプリケーションの機能を確認する。実際にリモートにアクセスしたり、ファイルを作成するような機能はモックに置き換わる
- Unit-Real test: リモートにアクセスしたり、ファイルを作成する可能性のあるモジュールのテスト
- Feature-Real test: アプリケーションの機能を確認する。安全な環境の下で、実際にリモートにアクセスしたり、ファイルを作成するような機能の動作確認を行う

## コーディングについて

- 実際にリモートにアクセスしたり、ファイルを作成するようなテストの作成は禁止。必ずモックを使用
- Mock ライブラリ等によるメソッドの差し替えは禁止。スタブ・ドライバクラスや依存性注入・テンプレートを使用する
- 単一責任原則に従い、モジュール・構造体を分割する。例えば、設定ファイルの解析の場合、「ファイルの読み込み」「データのバリデーション」「データアクセス」を分類
- 構造体の概要は必ずドキュメントコメントとして追加する。関数は規模が小さい場合、省略可
- バグを修正する場合、ソースコード中にバグの発生原因と解決策をコメントとして記載
- バグを修正する場合、関連するテストケースを追加・修正
- Unitテストは追加しない。複雑な状態やアルゴリズムを要求する場合に限り追加する。バグ修正時には原因となったテストケースを追加する。
- テストが失敗した際、原因が今回の修正によるものである場合は修正をするが、別の原因だった場合にはテストは修正せず、Failのままにしておく
