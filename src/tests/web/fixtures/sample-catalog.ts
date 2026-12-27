import type { SampleSources } from '../../../web/services/sample-catalog';
import { SampleCatalogImpl } from '../../../web/services/sample-catalog-impl';
import { deferred, type Deferred } from './deferred';

/** 読み込みを操作できる SampleCatalogImpl */
export interface ControlledSampleCatalog {
  catalog: SampleCatalogImpl;
  /** 目録の読み込みを呼んだ回数 */
  readonly manifestLoads: number;
  /** 次の目録の読み込みを、返した Deferred を解決するまで止める（解決には目録を渡す） */
  holdManifest(): Deferred<void>;
  /** 次の目録の読み込みを reject させる */
  failNextManifest(): void;
  /** id の本体の次の読み込みを、返した Deferred を解決するまで止める（解決には本体の結果を使う） */
  holdBody(id: string): Deferred<void>;
  /** id の本体の次の読み込みを reject させる */
  failNextBody(id: string): void;
}

/** glob のキー（実際の sample-sources と同じ形） */
export function sampleGlobKey(id: string): string {
  return `/packages/lgcell2-example/${id}/circuit.json`;
}

/**
 * メモリ上の SampleSources を返す関数で作った SampleCatalogImpl。
 * 目録の読み込み・本体のローダーのそれぞれを reject させたり、手で解決するまで止めたりできる
 */
export function controlledSampleCatalog(
  sources: SampleSources
): ControlledSampleCatalog {
  let manifestLoads = 0;
  let manifestGate: (() => Promise<void>) | null = null;
  const bodyGates = new Map<string, () => Promise<void>>();

  const takeBodyGate = (id: string) => {
    const gate = bodyGates.get(id);
    bodyGates.delete(id);
    return gate;
  };

  const globbed = Object.fromEntries(
    Object.entries(sources.globbed).map(([key, load]) => {
      const id = /\/([^/]+)\/circuit\.json$/.exec(key)?.[1] ?? key;
      return [
        key,
        async () => {
          const gate = takeBodyGate(id);
          if (gate) await gate();
          return load();
        },
      ];
    })
  );

  const catalog = new SampleCatalogImpl(async () => {
    manifestLoads++;
    const gate = manifestGate;
    manifestGate = null;
    if (gate) await gate();
    return { ...sources, globbed };
  });

  return {
    catalog,
    get manifestLoads() {
      return manifestLoads;
    },
    holdManifest() {
      const d = deferred<void>();
      manifestGate = () => d.promise;
      return d;
    },
    failNextManifest() {
      manifestGate = () => Promise.reject(new Error('chunk load failed'));
    },
    holdBody(id) {
      const d = deferred<void>();
      bodyGates.set(id, () => d.promise);
      return d;
    },
    failNextBody(id) {
      bodyGates.set(id, () => Promise.reject(new Error('chunk load failed')));
    },
  };
}
