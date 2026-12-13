import React from 'react';
import type { CircuitProblem } from '../types/circuit';
import { PROBLEM_MARK_INSET, gridToSvg } from '../utils/gridGeometry';
import styles from './GridProblems.module.scss';

export interface GridProblemsProps {
  /** 表示中の回路の問題 */
  problems: CircuitProblem[];
  cellSize: number;
}

/** GridProblems — 問題のあるセルを赤い破線の枠で囲む。ホバーでメッセージが見える（<title>） */
export function GridProblems({
  problems,
  cellSize,
}: GridProblemsProps): React.ReactNode {
  return (
    <>
      {problems.map((p, i) => {
        if (!p.pos) return null;
        const { x, y } = gridToSvg(p.pos.x, p.pos.y, cellSize);
        return (
          <g key={`problem-${i}`} data-problem-pos={`${p.pos.x},${p.pos.y}`}>
            <title>{p.message}</title>
            <rect
              x={x + PROBLEM_MARK_INSET}
              y={y + PROBLEM_MARK_INSET}
              width={cellSize - PROBLEM_MARK_INSET * 2}
              height={cellSize - PROBLEM_MARK_INSET * 2}
              className={styles.mark}
            />
          </g>
        );
      })}
    </>
  );
}
