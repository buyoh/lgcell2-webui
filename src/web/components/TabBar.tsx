import React from 'react';
import type { CircuitRef, PanelId, PanelState } from '../types/circuit';
import { circuitRefDisplayName } from '../types/circuit';
import { MainBadge } from './MainBadge';
import { NavList } from './ui/NavList';
import { ProblemBadge } from './ProblemBadge';
import styles from './TabBar.module.scss';

/** TabBar — タブの一覧表示、切り替え、削除を行うコンポーネント */
export interface TabBarProps {
  panels: PanelState[];
  activePanelId: PanelId | null;
  onTabSelect: (id: PanelId) => void;
  onTabClose: (id: PanelId) => void;
  /** 問題のある回路か */
  hasProblem?: (ref: CircuitRef) => boolean;
}

export function TabBar({
  panels,
  activePanelId,
  onTabSelect,
  onTabClose,
  hasProblem,
}: TabBarProps): React.ReactNode {
  // バグ修正: 旧実装は button 要素の中に閉じるボタンとして onClick 付きの span を置いており、
  // キーボードでタブを閉じられず、HTML としても不正（button 内の操作要素）だった。
  // NavList で選択ボタンと閉じるボタンを兄弟に並べる。
  return (
    <NavList
      variant="tabs"
      ariaLabel="開いている回路"
      removeLabel="閉じる"
      items={panels.map((panel) => {
        const path = panel.instancePath;
        const name = path
          ? path[path.length - 1]
          : circuitRefDisplayName(panel.circuitRef);
        const title = path
          ? `${path.join('/')} : ${circuitRefDisplayName(panel.circuitRef)}`
          : undefined;
        return {
          key: panel.id,
          name,
          content: (
            <>
              {panel.circuitRef.main && <MainBadge />}
              <span title={title}>{name}</span>
              {path && (
                <span
                  role="img"
                  aria-label="インスタンス"
                  className={styles.instance}
                >
                  ◉
                </span>
              )}
              {!path && hasProblem?.(panel.circuitRef) && <ProblemBadge />}
            </>
          ),
          current: panel.id === activePanelId,
          onSelect: () => onTabSelect(panel.id),
          onRemove: () => onTabClose(panel.id),
        };
      })}
    />
  );
}
