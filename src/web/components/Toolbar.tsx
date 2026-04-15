import React from 'react';
import type { EditorMode } from '../types/circuit';
import './styles/toolbar.scss';

export interface ToolbarProps {
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  cellSize: number;
  onCellSizeChange: (size: number) => void;
  subCircuitNames: string[];
  placementTarget: string | null;
  onPlacementTargetChange: (name: string | null) => void;
  isSubCircuit: boolean;
}

const MODES: { value: EditorMode; label: string }[] = [
  { value: 'view', label: 'View' },
  { value: 'positive', label: 'Positive' },
  { value: 'negative', label: 'Negative' },
  { value: 'delete', label: 'Delete' },
  { value: 'place-sub', label: 'Place' },
];

const PORT_MODES: { value: EditorMode; label: string }[] = [
  { value: 'place-input-port', label: 'Input Port' },
  { value: 'place-output-port', label: 'Output Port' },
];

/** Toolbar — エディタモード選択UI */
export function Toolbar({
  mode,
  onModeChange,
  cellSize,
  onCellSizeChange,
  subCircuitNames,
  placementTarget,
  onPlacementTargetChange,
  isSubCircuit,
}: ToolbarProps): React.ReactNode {
  const handleSizeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(e.target.value, 10);
    // 範囲外の値をクランプする
    const clampedValue = Math.min(256, Math.max(16, value));
    onCellSizeChange(clampedValue);
  };

  const noSubCircuits = subCircuitNames.length === 0;

  return (
    <div className="toolbar">
      <span className="toolbar__label">Mode:</span>
      <div className="toolbar__buttons">
        {MODES.map(({ value, label }) => (
          <button
            key={value}
            className={`toolbar__btn toolbar__btn--${value}${mode === value ? ' toolbar__btn--active' : ''}`}
            onClick={() => onModeChange(value)}
            disabled={value === 'place-sub' && noSubCircuits}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === 'place-sub' && (
        <>
          <span className="toolbar__label">Sub:</span>
          <select
            className="toolbar__select"
            value={placementTarget ?? ''}
            onChange={(e) => onPlacementTargetChange(e.target.value || null)}
          >
            {subCircuitNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </>
      )}
      {isSubCircuit && (
        <div className="toolbar__buttons">
          {PORT_MODES.map(({ value, label }) => (
            <button
              key={value}
              className={`toolbar__btn toolbar__btn--${value}${mode === value ? ' toolbar__btn--active' : ''}`}
              onClick={() => onModeChange(value)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <span className="toolbar__label toolbar__label--size">Size:</span>
      <input
        type="number"
        className="toolbar__size-input"
        min="16"
        max="256"
        step="1"
        value={cellSize}
        onChange={handleSizeChange}
      />
    </div>
  );
}
