import React from 'react';
import type { PanelId, PanelState } from '../types/circuit';
import { circuitRefDisplayName } from '../types/circuit';
import './styles/tabBar.scss';

/** TabBar — タブの一覧表示、切り替え、追加、削除を行うコンポーネント */
export interface TabBarProps {
  panels: PanelState[];
  activePanelId: PanelId;
  onTabSelect: (id: PanelId) => void;
  onTabAdd: () => void;
  onTabClose: (id: PanelId) => void;
}

export function TabBar({
  panels,
  activePanelId,
  onTabSelect,
  onTabAdd,
  onTabClose,
}: TabBarProps): React.ReactNode {
  return (
    <div className="tab-bar">
      {panels.map((panel) => (
        <button
          key={panel.id}
          className={`tab-bar__tab ${panel.id === activePanelId ? 'tab-bar__tab--active' : ''}`}
          onClick={() => onTabSelect(panel.id)}
        >
          <span className="tab-bar__tab-title">{circuitRefDisplayName(panel.circuitRef)}</span>
          {panels.length > 1 && (
            <span
              className="tab-bar__tab-close"
              onClick={(e) => {
                e.stopPropagation();
                onTabClose(panel.id);
              }}
            >
              ×
            </span>
          )}
        </button>
      ))}
      <button className="tab-bar__add" onClick={onTabAdd}>
        +
      </button>
    </div>
  );
}
