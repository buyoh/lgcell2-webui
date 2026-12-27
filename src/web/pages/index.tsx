import React from 'react';
import { CircuitContainer } from '../containers/CircuitContainer';
import { WasmSimulatorFactory } from '../services/wasmSimulatorFactory';
import { CircuitValidatorImpl } from '../services/circuit-validator';
import { HelpContainer } from '../containers/HelpContainer';
import { PreferenceSync } from '../containers/PreferenceSync';
import { ProjectSession } from '../containers/ProjectSession';
import { localPreferenceStorage } from '../services/preference-storage';
import { defaultProject } from '../stores/projectAtom';
import styles from './index.module.scss';

/** アプリ全体で共有するシミュレータファクトリ（状態を持たないため 1 つでよい） */
const simulatorFactory = new WasmSimulatorFactory();

/** 回路の検証。結果をメモ化するので、アプリ全体で 1 つだけ作る */
const circuitValidator = new CircuitValidatorImpl(simulatorFactory);

/** 利用者の設定（キーマップ）の保存先 */
const preferenceStorage = localPreferenceStorage();

export default function IndexPage(): React.ReactNode {
  return (
    <ProjectSession
      initialProject={defaultProject}
      preferenceStorage={preferenceStorage}
    >
      <PreferenceSync storage={preferenceStorage} />
      <div className={styles.app}>
        <header className={styles.header}>
          <h1 className={styles.title}>LGCELL2</h1>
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
