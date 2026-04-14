import React from 'react';
import type { PanelId, PanelState } from '../types/circuit';
import { circuitRefDisplayName } from '../types/circuit';
import './styles/tabBar.scss';

/** TabBar — タブの一覧表示、切り替え、削除を行うコンポーネント */
export interface TabBarProps {
  panels: PanelState[];
  activePanelId: PanelId | null;
  onTabSelect: (id: PanelId) => void;
  onTabClose: (id: PanelId) => void;
}

export function TabBar({
  panels,
  activePanelId,
  onTabSelect,
  onTabClose,
}: TabBarProps): React.ReactNode {
  return (
    <div className="tab-bar">
      {panels.map((panel) => (
        <button
          key={panel.id}
          className={
            'tab-bar__tab' +
            (panel.id === activePanelId ? ' tab-bar__tab--active' : '') +
            (panel.circuitRef.main ? ' tab-bar__tab--main' : '')
          }
          onClick={() => onTabSelect(panel.id)}
        >
          <span className="tab-bar__tab-title">
            {circuitRefDisplayName(panel.circuitRef)}
          </span>
          <span
            className="tab-bar__tab-close"
            onClick={(e) => {
              e.stopPropagation();
              onTabClose(panel.id);
            }}
          >
            ×
          </span>
        </button>
      ))}
    </div>
  );
}
