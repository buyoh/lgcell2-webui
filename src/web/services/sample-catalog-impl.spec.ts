import { describe, it, expect } from 'vitest';
import { SampleCatalogImpl, toLoaders } from './sample-catalog-impl';
import {
  SAMPLE_SOURCES_FORMAT_VERSION,
  type SampleSources,
} from './sample-catalog';
import { sampleSources } from './sample-sources';

/** メモリ上の SampleSources と、読み込みの回数・結果を操作できる読み込み関数 */
function memorySources() {
  const sources: SampleSources = {
    formatVersion: SAMPLE_SOURCES_FORMAT_VERSION,
    manifest: {
      samples: [
        { id: 'a', title: 'A', description: 'a' },
        { id: 'b', title: 'B', description: 'b' },
      ],
    },
    globbed: {
      '/packages/lgcell2-example/a/circuit.json': async () => '{"wires":[]}',
      '/packages/lgcell2-example/b/circuit.json': async () => '{"wires":[1]}',
    },
  };
  let calls = 0;
  let failNext = false;
  return {
    sources,
    get calls() {
      return calls;
    },
    failNext() {
      failNext = true;
    },
    load: async (): Promise<SampleSources> => {
      calls++;
      if (failNext) {
        failNext = false;
        throw new Error('chunk load failed');
      }
      return sources;
    },
  };
}

describe('sampleSources（実際の目録と glob）', () => {
  it('目録の id と glob の id が過不足なく一致し、目録の id に重複がない', () => {
    const manifestIds = sampleSources.manifest.samples.map((s) => s.id);
    expect(new Set(manifestIds).size).toBe(manifestIds.length);
    const globIds = Object.keys(toLoaders(sampleSources.globbed));
    expect([...globIds].sort()).toEqual([...manifestIds].sort());
  });

  it('formatVersion が SAMPLE_SOURCES_FORMAT_VERSION と等しい', () => {
    expect(sampleSources.formatVersion).toBe(SAMPLE_SOURCES_FORMAT_VERSION);
  });
});

describe('toLoaders', () => {
  it('glob のキー（/packages/lgcell2-example/<id>/circuit.json）を id にする', async () => {
    const loaders = toLoaders({
      '/packages/lgcell2-example/half_adder/circuit.json': async () => 'x',
    });
    expect(Object.keys(loaders)).toEqual(['half_adder']);
    await expect(loaders.half_adder()).resolves.toBe('x');
  });
});

describe('SampleCatalogImpl', () => {
  it('list は目録の順に返し、loadText は本体を返す', async () => {
    const m = memorySources();
    const catalog = new SampleCatalogImpl(m.load);
    expect((await catalog.list()).map((e) => e.id)).toEqual(['a', 'b']);
    await expect(catalog.loadText('b')).resolves.toBe('{"wires":[1]}');
  });

  it('目録の読み込みは 1 回だけ（list と loadText を続けて・並行して呼んでも）', async () => {
    const m = memorySources();
    const catalog = new SampleCatalogImpl(m.load);
    await Promise.all([catalog.list(), catalog.loadText('a'), catalog.list()]);
    await catalog.loadText('b');
    expect(m.calls).toBe(1);
  });

  it('目録の読み込みに失敗したら、次の呼び出しで読み込み直す', async () => {
    const m = memorySources();
    const catalog = new SampleCatalogImpl(m.load);
    m.failNext();
    await expect(catalog.list()).rejects.toThrow('chunk load failed');
    await expect(catalog.list()).resolves.toHaveLength(2);
    expect(m.calls).toBe(2);
  });

  it('目録にない id では reject する（Object.prototype のキーも含む）', async () => {
    const catalog = new SampleCatalogImpl(memorySources().load);
    await expect(catalog.loadText('missing')).rejects.toThrow();
    await expect(catalog.loadText('constructor')).rejects.toThrow();
  });

  it('formatVersion が違う SampleSources では list が reject する', async () => {
    const m = memorySources();
    const catalog = new SampleCatalogImpl(async () => ({
      ...m.sources,
      formatVersion: SAMPLE_SOURCES_FORMAT_VERSION + 1,
    }));
    await expect(catalog.list()).rejects.toThrow();
  });
});
