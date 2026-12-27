/*
 * サンプルの目録のチャンク（ビルドでは固定名の assets/sample-index.js）になるモジュール。
 * アプリのコードからは動的 import だけで参照する（静的に import するとメインのチャンクに入る。ESLint で禁止している）。
 * 実行時のコードは import しない（型の import だけ）。値を import すると、メインのチャンクへの静的な依存になりうるため
 */
import manifest from '../../../packages/lgcell2-example/index.json';
import type { SampleSources } from './sample-catalog';

/** 目録と、各サンプルの本体を遅延で読み込む関数の表（本体はサンプルごとのチャンクになる） */
export const sampleSources: SampleSources = {
  // SAMPLE_SOURCES_FORMAT_VERSION と同じ値（import せずに書く。一致は sample-catalog-impl.spec.ts で確かめる）
  formatVersion: 1,
  manifest,
  globbed: import.meta.glob<string>(
    '/packages/lgcell2-example/*/circuit.json',
    {
      query: '?raw',
      import: 'default',
    }
  ),
};
