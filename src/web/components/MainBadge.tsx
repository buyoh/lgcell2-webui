import React from 'react';
import styles from './MainBadge.module.scss';

/** MainBadge — Main 回路であることを示す ★。タブとサイドバーで共通に使う（装飾のため読み上げない） */
export function MainBadge(): React.ReactNode {
  return (
    <span className={styles.badge} aria-hidden="true">
      ★
    </span>
  );
}
