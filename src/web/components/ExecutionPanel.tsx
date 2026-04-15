import React from 'react';
import type { SimulationStatus } from '../types/circuit';
import './styles/executionPanel.scss';

export interface ExecutionPanelProps {
  status: SimulationStatus;
  tick: number;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  isSubCircuit: boolean;
}

/** ExecutionPanel — シミュレーション実行制御パネル */
export function ExecutionPanel({
  status,
  tick,
  onStart,
  onPause,
  onReset,
  isSubCircuit,
}: ExecutionPanelProps): React.ReactNode {
  const isRunning = status === 'running';

  return (
    <div className="execution-panel">
      {isSubCircuit && (
        <span className="execution-panel__info">
          サブ回路はシミュレーションできません
        </span>
      )}
      <span className="execution-panel__tick">
        Tick: {isSubCircuit ? '--' : tick}
      </span>
      <div className="execution-panel__buttons">
        <button
          className="execution-panel__btn execution-panel__btn--start"
          onClick={onStart}
          disabled={isSubCircuit || isRunning}
        >
          play
        </button>
        <button
          className="execution-panel__btn execution-panel__btn--pause"
          onClick={onPause}
          disabled={isSubCircuit || !isRunning}
        >
          pause
        </button>
        <button
          className="execution-panel__btn execution-panel__btn--reset"
          onClick={onReset}
          disabled={isSubCircuit}
        >
          reset
        </button>
      </div>
    </div>
  );
}
