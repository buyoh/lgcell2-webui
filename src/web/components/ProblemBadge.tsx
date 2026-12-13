import React from 'react';
import styles from './ProblemBadge.module.scss';

/** ProblemBadge — 問題のある回路に付ける ⚠。サイドバーとタブで共通に使う */
export function ProblemBadge(): React.ReactNode {
  return (
    <span role="img" aria-label="問題があります" className={styles.badge}>
      ⚠
    </span>
  );
}
