import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig, configDefaults } from 'vitest/config';
import viteConfig from './vite.config';

// Real テスト（実際にリモートへアクセスしたり、ファイルを作成したりするテスト）の配置
const REAL_TEST_PATTERNS = [
  'src/**/*.real.spec.{ts,tsx}',
  'src/tests.real/**/*.spec.{ts,tsx}',
];

/**
 * テスト設定。vite.config.ts と合成し、プラグイン・resolve 設定を共有する。
 * Fake テストと Real テストは project で分離する（AGENTS.md のテスト分類に対応）。
 */
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      globals: false,
      // CSS Modules 以外の CSS / SCSS は処理せず空モジュールとして扱う（Vitest の既定動作。明示しておく）。
      // CSS Modules は fake project で個別にコンパイルする
      css: false,
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        exclude: [
          'src/tests/**',
          'src/tests.real/**',
          'src/**/*.spec.{ts,tsx}',
        ],
      },
      projects: [
        {
          extends: true,
          test: {
            name: 'fake',
            environment: 'jsdom',
            // CSS Modules だけは実際にコンパイルし、本物のクラスマップを使う。
            // css: false の既定では存在しないキーにも文字列が返り、SCSS 側のクラス定義漏れを検出できないため
            css: { include: [/\.module\.scss$/] },
            setupFiles: ['./src/tests/setupTests.ts'],
            include: ['src/**/*.spec.{ts,tsx}'],
            exclude: [...configDefaults.exclude, ...REAL_TEST_PATTERNS],
          },
        },
        {
          extends: true,
          resolve: {
            alias: [
              {
                // パッケージ lgcell2-core の入口（.wasm を ES モジュールとして import する）を、Node で .wasm を
                // ファイルから読み込むローダーに差し替える。vite-plugin-wasm は fetch で読み込むため、
                // サーバーのない Vitest では使えない
                // パッケージ名だけでなく、入口ファイルを直接指す import も差し替える（_bg は差し替えない）
                find: /^lgcell2-core(\/lgcell2_core(\.js)?)?$/,
                replacement: fileURLToPath(
                  new URL(
                    './src/tests.real/fixtures/lgcell2-core-node.ts',
                    import.meta.url
                  )
                ),
              },
            ],
          },
          test: {
            name: 'real',
            // Real テストはファイル I/O・リモートアクセスを行うため Node 環境で実行する
            environment: 'node',
            include: REAL_TEST_PATTERNS,
          },
        },
      ],
    },
  })
);
