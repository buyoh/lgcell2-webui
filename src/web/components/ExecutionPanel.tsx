import React from 'react';
import type { SimulationStatus } from '../types/circuit';
import './styles/executionPanel.scss';

export interface ExecutionPanelProps {
  status: SimulationStatus;
  tick: number;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
}

/** ExecutionPanel — シミュレーション実行制御パネル */
export function ExecutionPanel({
  status,
  tick,
  onStart,
  onPause,
  onReset,
}: ExecutionPanelProps): React.ReactNode {
  const isRunning = status === 'running';

  return (
    <div className="execution-panel">
      <span className="execution-panel__tick">Tick: {tick}</span>
      <div className="execution-panel__buttons">
        <button
          className="execution-panel__btn execution-panel__btn--start"
          onClick={onStart}
          disabled={isRunning}
        >
          play
        </button>
        <button
          className="execution-panel__btn execution-panel__btn--pause"
          onClick={onPause}
          disabled={!isRunning}
        >
          pause
        </button>
        <button
          className="execution-panel__btn execution-panel__btn--reset"
          onClick={onReset}
        >
          reset
        </button>
      </div>
    </div>
  );
}
