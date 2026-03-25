import React from 'react';
import { Provider } from 'jotai';
import { CircuitContainer } from '../containers/CircuitContainer';

export default function IndexPage(): React.ReactNode {
  return (
    <Provider>
      <div className="app">
        <header className="app-header">
          <h1>LGCELL2</h1>
        </header>
        <main className="app-main app-main--circuit">
          <CircuitContainer />
        </main>
      </div>
    </Provider>
  );
}
