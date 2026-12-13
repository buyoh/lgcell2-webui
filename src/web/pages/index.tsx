import React from 'react';
import { Provider } from 'jotai';
import { CircuitContainer } from '../containers/CircuitContainer';
import { WasmSimulatorFactory } from '../services/wasmSimulatorFactory';
import { CircuitValidatorImpl } from '../services/circuit-validator';
import styles from './index.module.scss';

/** アプリ全体で共有するシミュレータファクトリ（状態を持たないため 1 つでよい） */
const simulatorFactory = new WasmSimulatorFactory();

/** 回路の検証。結果をメモ化するので、アプリ全体で 1 つだけ作る */
const circuitValidator = new CircuitValidatorImpl(simulatorFactory);

export default function IndexPage(): React.ReactNode {
  return (
    <Provider>
      <div className={styles.app}>
        <header className={styles.header}>
          <h1 className={styles.title}>LGCELL2</h1>
        </header>
        <main className={styles.main}>
          <CircuitContainer
            simulatorFactory={simulatorFactory}
            circuitValidator={circuitValidator}
          />
        </main>
      </div>
    </Provider>
  );
}
