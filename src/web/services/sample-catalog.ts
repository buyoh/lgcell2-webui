/** 一覧に出すサンプル */
export interface SampleEntry {
  id: string;
  title: string;
  description: string;
}

/** サンプルの一覧と、本体の読み込み */
export interface SampleCatalog {
  /**
   * 目録の順。初回の呼び出しで目録のチャンクを読み込み、以後は同じ結果を返す。
   * 取得に失敗・版が違えば reject し、次の呼び出しで読み込み直しを試みる（ブラウザが失敗を覚えていれば再取得されないことがある）
   */
  list(): Promise<readonly SampleEntry[]>;
  /** サンプルの回路 JSON のテキスト。目録のチャンクがまだなら先に読み込む。id が目録にない・チャンクの取得に失敗したら reject */
  loadText(id: string): Promise<string>;
}

/** 目録（packages/lgcell2-example/index.json の形） */
export interface SampleManifest {
  samples: SampleEntry[];
}

/** SampleSources の形の版。形を変えたら上げる（sample-sources.ts の値も合わせる） */
export const SAMPLE_SOURCES_FORMAT_VERSION = 1;

/** 目録のチャンクが export するもの（別々に配布されうるメインと目録のチャンクの間の取り決め） */
export interface SampleSources {
  formatVersion: number;
  manifest: SampleManifest;
  /** import.meta.glob の結果そのもの（キーは /packages/lgcell2-example/<id>/circuit.json） */
  globbed: Record<string, () => Promise<string>>;
}

/** id → テキストを読み込む関数 */
export type SampleLoaders = Readonly<Record<string, () => Promise<string>>>;
