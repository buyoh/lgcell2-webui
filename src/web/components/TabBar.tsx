import React from 'react';
import type { CircuitRef, PanelId, PanelState } from '../types/circuit';
import type { ConsoleRef } from '../types/console';
import { circuitRefDisplayName } from '../types/circuit';
import { MainBadge } from './MainBadge';
import { NavList, type NavListItem } from './ui/NavList';
import { ProblemBadge } from './ProblemBadge';
import styles from './TabBar.module.scss';

/** TabBar — タブ（回路・コンソール）の一覧表示、切り替え、削除を行うコンポーネント */
export interface TabBarProps {
  panels: PanelState[];
  activePanelId: PanelId | null;
  onTabSelect: (id: PanelId) => void;
  onTabClose: (id: PanelId) => void;
  /** 問題のある回路か */
  hasProblem?: (ref: CircuitRef) => boolean;
  /** コンソールの表示名。省略時はコンソール名 */
  consoleName?: (ref: ConsoleRef) => string;
  /** 問題のあるコンソールか */
  consoleHasProblem?: (ref: ConsoleRef) => boolean;
}

export function TabBar({
  panels,
  activePanelId,
  onTabSelect,
  onTabClose,
  hasProblem,
  consoleName,
  consoleHasProblem,
}: TabBarProps): React.ReactNode {
  // バグ修正: 旧実装は button 要素の中に閉じるボタンとして onClick 付きの span を置いており、
  // キーボードでタブを閉じられず、HTML としても不正（button 内の操作要素）だった。
  // NavList で選択ボタンと閉じるボタンを兄弟に並べる。
  return (
    <NavList
      variant="tabs"
      ariaLabel="開いているタブ"
      removeLabel="閉じる"
      items={panels.map((panel): NavListItem => {
        const common = {
          key: panel.id,
          current: panel.id === activePanelId,
          onSelect: () => onTabSelect(panel.id),
          onRemove: () => onTabClose(panel.id),
        };
        if (panel.kind === 'console') {
          const name = consoleName?.(panel.consoleRef) ?? panel.consoleRef.name;
          return {
            ...common,
            name,
            content: (
              <>
                <span
                  role="img"
                  aria-label="コンソール"
                  className={styles.console}
                >
                  ▣
                </span>
                <span>{name}</span>
                {consoleHasProblem?.(panel.consoleRef) && <ProblemBadge />}
              </>
            ),
          };
        }
        const path = panel.instancePath;
        const name = path
          ? path[path.length - 1]
          : circuitRefDisplayName(panel.circuitRef);
        const title = path
          ? `${path.join('/')} : ${circuitRefDisplayName(panel.circuitRef)}`
          : undefined;
        return {
          ...common,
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
        };
      })}
    />
  );
}
