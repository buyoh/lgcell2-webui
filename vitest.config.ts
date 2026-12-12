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
      // CSS / SCSS は処理せず空モジュールとして扱う（Vitest の既定動作。明示しておく）
      css: false,
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        exclude: [
          'src/tests/**',
          'src/tests.real/**',
          'src/**/*.spec.{ts,tsx}',
          'src/web/libs/**',
        ],
      },
      projects: [
        {
          extends: true,
          test: {
            name: 'fake',
            environment: 'jsdom',
            setupFiles: ['./src/tests/setupTests.ts'],
            include: ['src/**/*.spec.{ts,tsx}'],
            exclude: [...configDefaults.exclude, ...REAL_TEST_PATTERNS],
          },
        },
        {
          extends: true,
          test: {
            name: 'real',
            // Real テストはファイル I/O・リモートアクセスを行うため Node 環境で実行する
            environment: 'node',
            include: REAL_TEST_PATTERNS,
          },
        },
      ],
    },
  }),
);
