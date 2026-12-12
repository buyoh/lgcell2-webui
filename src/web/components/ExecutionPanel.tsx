import React from 'react';
import type { SimulationStatus } from '../types/circuit';
import { Button } from './ui/Button';
import styles from './ExecutionPanel.module.scss';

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
    <div className={styles.panel}>
      {isSubCircuit && (
        <span className={styles.info}>
          サブ回路はシミュレーションできません
        </span>
      )}
      <span className={styles.tick}>Tick: {isSubCircuit ? '--' : tick}</span>
      <div className={styles.buttons}>
        <Button
          variant="success"
          onClick={onStart}
          disabled={isSubCircuit || isRunning}
        >
          play
        </Button>
        <Button
          variant="warning"
          onClick={onPause}
          disabled={isSubCircuit || !isRunning}
        >
          pause
        </Button>
        <Button variant="danger" onClick={onReset} disabled={isSubCircuit}>
          reset
        </Button>
      </div>
    </div>
  );
}
