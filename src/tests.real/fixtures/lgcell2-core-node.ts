/*
 * Node（Vitest）で lgcell2-core の生成物（wasm-pack --target bundler の出力）を読み込むローダー。
 *
 * 生成物の入口 lgcell2_core.js は `.wasm` を ES モジュールとして import し、Vite では vite-plugin-wasm が
 * それを fetch で読み込む。Vitest（Node）には fetch で取りに行くサーバーがないため失敗する。
 * Real テストでは vitest.config.ts の alias で入口をこのファイルに差し替え、`.wasm` をファイルから読んで
 * 初期化する。初期化の手順は入口 lgcell2_core.js と同じ（__wbg_set_wasm → __wbindgen_start）。
 */
import { readFile } from 'node:fs/promises';
import * as bg from '../../web/libs/lgcell2-core/lgcell2_core_bg.js';

const wasmPath = new URL(
  '../../web/libs/lgcell2-core/lgcell2_core_bg.wasm',
  import.meta.url
);
const { instance } = await WebAssembly.instantiate(await readFile(wasmPath), {
  './lgcell2_core_bg.js': bg as unknown as WebAssembly.ModuleImports,
});
bg.__wbg_set_wasm(instance.exports);
(instance.exports.__wbindgen_start as () => void)();

// 入口 lgcell2_core.js と違い、内部用の __wbg_* も公開されるが、テストからは使わない
export * from '../../web/libs/lgcell2-core/lgcell2_core_bg.js';
