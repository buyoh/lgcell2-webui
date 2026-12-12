import React from 'react';
import type { CircuitRef, SubCircuitRef } from '../types/circuit';
import { circuitRefDisplayName, circuitRefEquals } from '../types/circuit';
import { MainBadge } from './MainBadge';
import { Button } from './ui/Button';
import { NavList } from './ui/NavList';
import styles from './CircuitListSidebar.module.scss';

/** CircuitListSidebar — 左サイドバーに回路一覧を表示するコンポーネント */
export interface CircuitListSidebarProps {
  circuitRefs: CircuitRef[];
  activeCircuitRef: CircuitRef | null;
  openCircuitRefs: CircuitRef[];
  onCircuitSelect: (ref: CircuitRef) => void;
  onAddSubCircuit: () => void;
  onDeleteSubCircuit: (ref: SubCircuitRef) => void;
}

export function CircuitListSidebar({
  circuitRefs,
  activeCircuitRef,
  openCircuitRefs,
  onCircuitSelect,
  onAddSubCircuit,
  onDeleteSubCircuit,
}: CircuitListSidebarProps): React.ReactNode {
  // バグ修正: 旧実装は onClick 付きの li / span（疑似ボタン）で、キーボードで回路の選択・削除ができなかった。
  // 削除ボタンは hover 時だけ display されていたため、マウス以外では到達できなかった。
  // NavList で選択ボタンと削除ボタン（hover / focus 時に表示）を兄弟の button 要素にする。
  return (
    <aside className={styles.sidebar}>
      <h2 className={styles.header}>Circuits</h2>
      <NavList
        variant="list"
        ariaLabel="回路一覧"
        removeLabel="削除"
        revealRemoveOnHover
        className={styles.list}
        items={circuitRefs.map((ref) => {
          const name = circuitRefDisplayName(ref);
          const isActive =
            activeCircuitRef !== null &&
            circuitRefEquals(ref, activeCircuitRef);
          const isOpen = openCircuitRefs.some((o) => circuitRefEquals(o, ref));
          return {
            key: ref.main ? '__main__' : ref.id,
            name,
            content: (
              <>
                {ref.main && <MainBadge />}
                <span className={styles.name}>{name}</span>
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
            current: isActive,
            onSelect: () => onCircuitSelect(ref),
            onRemove: ref.main ? undefined : () => onDeleteSubCircuit(ref),
          };
        })}
      />
      <div className={styles.addArea}>
        <Button
          variant="ghost"
          className={styles.addButton}
          onClick={onAddSubCircuit}
        >
          + 追加
        </Button>
      </div>
    </aside>
  );
}
