import {
  SAMPLE_SOURCES_FORMAT_VERSION,
  type SampleCatalog,
  type SampleEntry,
  type SampleLoaders,
  type SampleSources,
} from './sample-catalog';

/** glob のキー（/packages/lgcell2-example/<id>/circuit.json）からサンプルの id を取り出す */
const GLOB_KEY_PATTERN = /\/([^/]+)\/circuit\.json$/;

/** glob の結果を id → 読み込み関数にする（純粋関数） */
export function toLoaders(globbed: SampleSources['globbed']): SampleLoaders {
  return Object.fromEntries(
    Object.entries(globbed).flatMap(([key, load]) => {
      const match = GLOB_KEY_PATTERN.exec(key);
      return match ? [[match[1], load] as const] : [];
    })
  );
}

/** 目録のチャンクを読み込んだ結果 */
interface LoadedSamples {
  entries: readonly SampleEntry[];
  loaders: SampleLoaders;
}

/**
 * SampleCatalogImpl — 目録のチャンクを読み込む関数から作る実装。
 * 「版の確認 → 目録の項目と toLoaders の結果」を作る Promise を 1 つだけ持ち（list と loadText で共有）、reject したら捨てる
 */
export class SampleCatalogImpl implements SampleCatalog {
  private loading: Promise<LoadedSamples> | null = null;

  constructor(private readonly loadSources: () => Promise<SampleSources>) {}

  private load(): Promise<LoadedSamples> {
    if (this.loading) return this.loading;
    // loadSources が同期的に throw しても reject として扱う
    const loading = Promise.resolve()
      .then(() => this.loadSources())
      .then((sources): LoadedSamples => {
        if (sources.formatVersion !== SAMPLE_SOURCES_FORMAT_VERSION) {
          throw new Error(
            `サンプルの目録の版が違います（${sources.formatVersion}。期待する版は ${SAMPLE_SOURCES_FORMAT_VERSION}）`
          );
        }
        return {
          entries: sources.manifest.samples,
          loaders: toLoaders(sources.globbed),
        };
      });
    this.loading = loading;
    // 失敗したら捨てて、次の呼び出しで読み込み直す
    loading.catch(() => {
      if (this.loading === loading) this.loading = null;
    });
    return loading;
  }

  async list(): Promise<readonly SampleEntry[]> {
    return (await this.load()).entries;
  }

  async loadText(id: string): Promise<string> {
    const { entries, loaders } = await this.load();
    const known =
      entries.some((e) => e.id === id) &&
      Object.prototype.hasOwnProperty.call(loaders, id);
    if (!known) throw new Error(`サンプル ${id} は目録にありません`);
    return loaders[id]();
  }
}
