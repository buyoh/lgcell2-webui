import React from 'react';
import type { ConsoleEntry, ConsoleRef } from '../types/console';
import { consoleRefEquals } from '../types/console';
import { Button } from './ui/Button';
import { NavList } from './ui/NavList';
import { ProblemBadge } from './ProblemBadge';
import styles from './ConsoleListSection.module.scss';

export interface ConsoleListSectionProps {
  consoles: ConsoleEntry[];
  /** アクティブなタブのコンソール */
  activeConsoleRef: ConsoleRef | null;
  /** タブで開いているコンソール */
  openConsoleRefs: ConsoleRef[];
  onSelect: (ref: ConsoleRef) => void;
  onAdd: () => void;
  onRemove: (ref: ConsoleRef) => void;
  /** 問題のあるコンソールか */
  hasProblem?: (ref: ConsoleRef) => boolean;
}

/**
 * ConsoleListSection — サイドバーの「Consoles」。見出し・NavList の構成は Circuits と同じ。
 * 選択でコンソールタブを開き、削除ボタン（hover / focus で表示）で消す
 */
export function ConsoleListSection({
  consoles,
  activeConsoleRef,
  openConsoleRefs,
  onSelect,
  onAdd,
  onRemove,
  hasProblem,
}: ConsoleListSectionProps): React.ReactNode {
  return (
    <>
      <h2 className={styles.header}>Consoles</h2>
      <NavList
        variant="list"
        ariaLabel="コンソール一覧"
        removeLabel="削除"
        revealRemoveOnHover
        items={consoles.map((entry) => {
          const isOpen = openConsoleRefs.some((r) =>
            consoleRefEquals(r, entry.ref)
          );
          return {
            key: entry.ref.name,
            name: entry.displayName,
            content: (
              <>
                <span className={styles.name}>{entry.displayName}</span>
                {hasProblem?.(entry.ref) && <ProblemBadge />}
                {isOpen && (
                  <span
                    role="img"
                    aria-label="開いている"
                    className={styles.openIndicator}
                  >
                    ●
                  </span>
                )}
              </>
            ),
            current:
              activeConsoleRef !== null &&
              consoleRefEquals(activeConsoleRef, entry.ref),
            onSelect: () => onSelect(entry.ref),
            onRemove: () => onRemove(entry.ref),
          };
        })}
      />
      <div className={styles.addArea}>
        <Button variant="ghost" className={styles.addButton} onClick={onAdd}>
          + コンソールを追加
        </Button>
      </div>
    </>
  );
}
