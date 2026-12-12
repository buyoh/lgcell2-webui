import React from 'react';
import { Provider } from 'jotai';
import { CircuitContainer } from '../containers/CircuitContainer';
import { WasmSimulatorFactory } from '../services/wasmSimulatorFactory';
import styles from './index.module.scss';

/** アプリ全体で共有するシミュレータファクトリ（状態を持たないため 1 つでよい） */
const simulatorFactory = new WasmSimulatorFactory();

export default function IndexPage(): React.ReactNode {
  return (
    <Provider>
      <div className={styles.app}>
        <header className={styles.header}>
          <h1 className={styles.title}>LGCELL2</h1>
        </header>
        <main className={styles.main}>
          <CircuitContainer simulatorFactory={simulatorFactory} />
        </main>
      </div>
    </Provider>
  );
}
