import React from 'react';
import type { CircuitProblem } from '../types/circuit';
import { circuitRefDisplayName } from '../types/circuit';
import { Button } from './ui/Button';
import { NavList } from './ui/NavList';
import styles from './ProblemsPanel.module.scss';

export interface ProblemsPanelProps {
  problems: CircuitProblem[];
  /** 一覧を展開しているか（実行パネルの「Main に問題があります」からも開くため、親が持つ） */
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  /** 行のクリック。該当の回路のタブを開き、セルを中央へ寄せる */
  onSelect: (problem: CircuitProblem) => void;
}

function problemKey(p: CircuitProblem, i: number): string {
  const circuit = p.circuit.main ? 'main' : `def:${p.circuit.id}`;
  return `${circuit}|${p.code}|${p.pos ? `${p.pos.x},${p.pos.y}` : ''}|${i}`;
}

/** ProblemsPanel — 回路の問題の一覧。既定は 1 行（件数）で、クリックで展開する */
export function ProblemsPanel({
  problems,
  expanded,
  onExpandedChange,
  onSelect,
}: ProblemsPanelProps): React.ReactNode {
  const count = problems.length;
  return (
    <section className={styles.panel} aria-label="問題">
      {count === 0 ? (
        <p className={styles.ok}>✓ 問題はありません</p>
      ) : (
        <Button
          variant="subtle"
          size="sm"
          className={styles.head}
          aria-expanded={expanded}
          onClick={() => onExpandedChange(!expanded)}
        >
          <span className={styles.count}>⚠ 問題 ({count})</span>
          <span className={styles.hint}>
            {expanded ? '▾ クリックで閉じる' : '▸ クリックで開く'}
          </span>
        </Button>
      )}
      {count > 0 && expanded && (
        <NavList
          variant="list"
          tone="light"
          ariaLabel="問題の一覧"
          removeLabel="削除"
          className={styles.list}
          items={problems.map((p, i) => {
            const name = circuitRefDisplayName(p.circuit);
            return {
              key: problemKey(p, i),
              name,
              current: false,
              onSelect: () => onSelect(p),
              content: (
                <>
                  <span className={styles.circuit}>{name}</span>
                  <span className={styles.pos}>
                    {p.pos ? `(${p.pos.x}, ${p.pos.y})` : '—'}
                  </span>
                  <span className={styles.message}>{p.message}</span>
                  <span className={styles.code}>{p.code}</span>
                </>
              ),
            };
          })}
        />
      )}
    </section>
  );
}
