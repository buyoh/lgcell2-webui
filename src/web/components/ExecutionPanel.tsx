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
  /** Main に問題があり、開始できない */
  blocked: boolean;
  /** 「Main に問題があります」のクリック（問題パネルを開く） */
  onShowProblems: () => void;
}

/** ExecutionPanel — シミュレーション実行制御パネル。どのタブを見ていても Main 回路を動かす */
export function ExecutionPanel({
  status,
  tick,
  onStart,
  onPause,
  onReset,
  blocked,
  onShowProblems,
}: ExecutionPanelProps): React.ReactNode {
  const isRunning = status === 'running';

  return (
    <div className={styles.panel}>
      <span className={styles.info}>Main をシミュレーション</span>
      <span className={styles.tick}>Tick: {tick}</span>
      <div className={styles.buttons}>
        <Button
          variant="success"
          onClick={onStart}
          disabled={isRunning || blocked}
        >
          play
        </Button>
        <Button variant="warning" onClick={onPause} disabled={!isRunning}>
          pause
        </Button>
        <Button variant="danger" onClick={onReset}>
          reset
        </Button>
      </div>
      {blocked && (
        <Button variant="subtle" size="sm" onClick={onShowProblems}>
          <span className={styles.blocked}>⚠ Main に問題があります</span>
        </Button>
      )}
    </div>
  );
}
