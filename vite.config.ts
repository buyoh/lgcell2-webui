import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import wasm from 'vite-plugin-wasm';
import topLevelAwait from 'vite-plugin-top-level-await';

/** サンプルの目録のチャンク（src/web/services/sample-sources.ts）の固定の名前 */
const SAMPLE_INDEX_FILE = 'assets/sample-index.js';

/** preload の補助関数のチャンク。目録のチャンクが静的に依存してよい唯一のチャンク */
const PRELOAD_HELPER_FILE = /^assets\/preload-helper-[^/]+\.js$/;

/**
 * 目録のチャンクの前提をビルドで検査する。固定名のチャンクがない、または静的な依存が preload-helper 以外にあれば失敗させる。
 * 静的な依存がメインのエントリなどにあると、サンプルの更新でメインのチャンク名が変わる・古いメインのタブが新しい目録を読むと
 * 新しいエントリ全体が 2 つ目として実行される（Vite は警告しか出さないので、ここで止める）
 */
function sampleIndexChunkCheck(): Plugin {
  return {
    name: 'lgcell2-sample-index-check',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const chunk = bundle[SAMPLE_INDEX_FILE];
      if (!chunk || chunk.type !== 'chunk') {
        this.error(`${SAMPLE_INDEX_FILE} が生成されていません`);
      }
      const unexpected = chunk.imports.filter(
        (file) => !PRELOAD_HELPER_FILE.test(file)
      );
      if (unexpected.length > 0) {
        this.error(
          `${SAMPLE_INDEX_FILE} が preload-helper 以外に静的に依存しています: ${unexpected.join(', ')}`
        );
      }
    },
  };
}

export default defineConfig({
  server: {
    port: 5173,
  },
  plugins: [
    react(),
    wasm(),
    topLevelAwait(),
    sampleIndexChunkCheck(),
  ],
  css: {
    preprocessorOptions: {
      scss: {
        // 共有スタイル（colors / tokens / mixins）を `@use 'colors' as *;` の形で参照できるようにする
        loadPaths: [path.resolve(__dirname, 'src/web/components/styles')],
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        // サンプルの目録のチャンクだけを固定名にする。ハッシュ付きにすると、サンプルを 1 つ直すだけで
        // ハッシュが参照元へ連鎖し、メインのチャンク名が変わる（packages/lgcell2-example の README.md・リポジトリの README.md）
        chunkFileNames: (chunk) =>
          chunk.facadeModuleId?.endsWith('/src/web/services/sample-sources.ts')
            ? SAMPLE_INDEX_FILE
            : 'assets/[name]-[hash].js',
        // preload の補助関数を独立のチャンクにし、目録のチャンクがメインのエントリに依存しないようにする
        manualChunks: (id) =>
          id.includes('vite/preload-helper') ? 'preload-helper' : undefined,
      },
    },
  },
});
