import React from 'react';
import './styles/paneHeader.scss';

export interface PaneHeaderProps {
  panelTitle: string;
  isActive: boolean;
  isSinglePane: boolean;
  onSplitHorizontal: () => void;
  onSplitVertical: () => void;
  onClosePane: () => void;
  onActivate: () => void;
}

/** PaneHeader — 各ペインの上部に表示するヘッダー */
export function PaneHeader({
  panelTitle,
  isActive,
  isSinglePane,
  onSplitHorizontal,
  onSplitVertical,
  onClosePane,
  onActivate,
}: PaneHeaderProps): React.ReactNode {
  return (
    <div
      className={`pane-header ${isActive ? 'pane-header--active' : ''}`}
      onMouseDown={onActivate}
    >
      <span className="pane-header__title">{panelTitle}</span>
      <div className="pane-header__actions">
        <button
          className="pane-header__btn"
          onClick={onSplitHorizontal}
          title="Split Right"
        >
          ⫼
        </button>
        <button
          className="pane-header__btn"
          onClick={onSplitVertical}
          title="Split Down"
        >
          ⫞
        </button>
        {!isSinglePane && (
          <button
            className="pane-header__btn pane-header__btn--close"
            onClick={onClosePane}
            title="Close Pane"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}
