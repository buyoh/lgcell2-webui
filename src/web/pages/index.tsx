import React from 'react';
import { CircuitContainer } from '../containers/CircuitContainer';
import { WasmSimulatorFactory } from '../services/wasmSimulatorFactory';
import { CircuitValidatorImpl } from '../services/circuit-validator';
import { HelpContainer } from '../containers/HelpContainer';
import { PreferenceSync } from '../containers/PreferenceSync';
import { ProjectSession } from '../containers/ProjectSession';
import { ProjectFileContainer } from '../containers/ProjectFileContainer';
import { localPreferenceStorage } from '../services/preference-storage';
import { browserTextFilePicker } from '../services/text-file-picker';
import { browserTextFileDownloader } from '../services/text-file-downloader';
import { localProjectStorage } from '../services/project-storage';
import { ProjectFileParserImpl } from '../services/project-file-parser-impl';
import { SampleCatalogImpl } from '../services/sample-catalog-impl';
import { defaultProject } from '../stores/projectAtom';
import styles from './index.module.scss';

/** アプリ全体で共有するシミュレータファクトリ（状態を持たないため 1 つでよい） */
const simulatorFactory = new WasmSimulatorFactory();

/** 回路の検証。結果をメモ化するので、アプリ全体で 1 つだけ作る */
const circuitValidator = new CircuitValidatorImpl(simulatorFactory);

/** 利用者の設定（キーマップ）の保存先 */
const preferenceStorage = localPreferenceStorage();

/** プロジェクトのファイル操作の外界との境界（ファイル選択・ダウンロード・localStorage・検証・サンプル） */
const picker = browserTextFilePicker();
const downloader = browserTextFileDownloader();
const projectStorage = localProjectStorage();
const projectFileParser = new ProjectFileParserImpl();
/** サンプルの目録は別チャンク（assets/sample-index.js）。動的 import だけで参照する */
const sampleCatalog = new SampleCatalogImpl(() =>
  import('../services/sample-sources').then((m) => m.sampleSources)
);

export default function IndexPage(): React.ReactNode {
  return (
    <ProjectSession
      initialProject={defaultProject}
      preferenceStorage={preferenceStorage}
    >
      <PreferenceSync storage={preferenceStorage} />
      <div className={styles.app}>
        <header className={styles.header}>
          <div className={styles.headerStart}>
            <h1 className={styles.title}>LGCELL2</h1>
            <ProjectFileContainer
              picker={picker}
              downloader={downloader}
              storage={projectStorage}
              parser={projectFileParser}
              catalog={sampleCatalog}
            />
          </div>
          <HelpContainer />
        </header>
        <main className={styles.main}>
          <CircuitContainer
            simulatorFactory={simulatorFactory}
            circuitValidator={circuitValidator}
          />
        </main>
      </div>
    </ProjectSession>
  );
}
