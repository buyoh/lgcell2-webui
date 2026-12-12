import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import wasm from 'vite-plugin-wasm';
import topLevelAwait from 'vite-plugin-top-level-await';

export default defineConfig({
  server: {
    port: 5173,
  },
  plugins: [
    react(),
    wasm(),
    topLevelAwait(),
  ],
  css: {
    preprocessorOptions: {
      scss: {
        // 共有スタイル（colors / tokens / mixins）を `@use 'colors' as *;` の形で参照できるようにする
        loadPaths: [path.resolve(__dirname, 'src/web/components/styles')],
      },
    },
  },
});
