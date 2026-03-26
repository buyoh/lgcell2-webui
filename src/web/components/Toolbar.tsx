import React from 'react';
import type { EditorMode } from '../types/circuit';
import './styles/toolbar.scss';

export interface ToolbarProps {
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
}

const MODES: { value: EditorMode; label: string }[] = [
  { value: 'view', label: 'View' },
  { value: 'positive', label: 'Positive' },
  { value: 'negative', label: 'Negative' },
  { value: 'delete', label: 'Delete' },
];

/** Toolbar — エディタモード選択UI */
export function Toolbar({ mode, onModeChange }: ToolbarProps): React.ReactNode {
  return (
    <div className="toolbar">
      <span className="toolbar__label">Mode:</span>
      <div className="toolbar__buttons">
        {MODES.map(({ value, label }) => (
          <button
            key={value}
            className={`toolbar__btn toolbar__btn--${value}${mode === value ? ' toolbar__btn--active' : ''}`}
            onClick={() => onModeChange(value)}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
