import React from 'react';
import { Provider } from 'jotai';
import { CircuitContainer } from '../containers/CircuitContainer';
import styles from './index.module.scss';

export default function IndexPage(): React.ReactNode {
  return (
    <Provider>
      <div className={styles.app}>
        <header className={styles.header}>
          <h1 className={styles.title}>LGCELL2</h1>
        </header>
        <main className={styles.main}>
          <CircuitContainer />
        </main>
      </div>
    </Provider>
  );
}
