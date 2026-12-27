import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactPlugin from 'eslint-plugin-react';
import eslintConfigPrettier from 'eslint-config-prettier';
import globals from 'globals';
import vitest from '@vitest/eslint-plugin';

export default tseslint.config(
  {
    ignores: ['node_modules/', 'build/', 'dist/', 'coverage/', 'packages/lgcell2-core/', 'packages/lgcell2-example/'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      react: reactPlugin,
    },
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.es2020,
      },
      parserOptions: {
        ecmaVersion: 2020,
        sourceType: 'module',
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    settings: {
      react: {
        version: 'detect',
      },
    },
    rules: {
      'linebreak-style': ['error', 'unix'],
      quotes: ['error', 'single'],
      semi: ['error', 'always'],
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'react/jsx-uses-vars': 'warn',
      'react/react-in-jsx-scope': 'off',
    },
  },
  {
    // サンプルの目録のモジュールは動的 import（import()）だけで参照する。静的に import するとメインのチャンクに入り、
    // サンプルの更新でメインのチャンクが変わる。テストからの静的 import は構わない（Vitest はバンドルしない）
    files: ['src/web/**/*.{ts,tsx}'],
    ignores: ['src/**/*.spec.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)sample-sources$',
              message:
                'sample-sources は import() だけで参照する（静的に import するとメインのチャンクに入る）',
            },
          ],
        },
      ],
    },
  },
  {
    // テストコードの誤り（it.only の消し忘れ、expect のないテスト、条件付きの expect など）を検出する
    files: ['src/**/*.spec.{ts,tsx}'],
    plugins: { vitest },
    rules: {
      ...vitest.configs.recommended.rules,
      // Vitest の expect は第 2 引数に失敗時のメッセージを取れる（expect(value, message)）
      'vitest/valid-expect': ['error', { maxArgs: 2 }],
    },
  },
  eslintConfigPrettier
);
