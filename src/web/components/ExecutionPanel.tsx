import React from 'react';
import type { SimulationStatus } from '../types/circuit';
import { Button } from './ui/Button';
import styles from './ExecutionPanel.module.scss';

export interface ExecutionPanelProps {
  status: SimulationStatus;
  tick: number;
  onStart: () => void;
  onPause: () => void;
  /** 止める（tick を 0 に戻す）。止めると回路を編集できる */
  onStop: () => void;
  /** Main に問題があり、開始できない */
  blocked: boolean;
  /** 「Main に問題があります」のクリック（問題パネルを開く） */
  onShowProblems: () => void;
}

/**
 * ExecutionPanel — シミュレーション実行制御パネル。どのタブを見ていても Main 回路を動かす。
 * 実行中・一時停止中は回路を編集できないので、stop で止めてから編集する
 */
export function ExecutionPanel({
  status,
  tick,
  onStart,
  onPause,
  onStop,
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
        <Button
          variant="danger"
          onClick={onStop}
          disabled={status === 'stopped'}
        >
          stop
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
