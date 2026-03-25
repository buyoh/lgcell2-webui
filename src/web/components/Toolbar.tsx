import React, { useState } from 'react';
import type { WireKind } from '../types/circuit';
import './styles/toolbar.scss';

/** Toolbar — Wire種別選択UI（機能は未実装、UI骨組みのみ） */
export function Toolbar(): React.ReactNode {
  const [selectedKind, setSelectedKind] = useState<WireKind>('positive');

  return (
    <div className="toolbar">
      <span className="toolbar__label">Wire:</span>
      <div className="toolbar__buttons">
        <button
          className={`toolbar__btn toolbar__btn--positive${selectedKind === 'positive' ? ' toolbar__btn--active' : ''}`}
          onClick={() => setSelectedKind('positive')}
        >
          Positive
        </button>
        <button
          className={`toolbar__btn toolbar__btn--negative${selectedKind === 'negative' ? ' toolbar__btn--active' : ''}`}
          onClick={() => setSelectedKind('negative')}
        >
          Negative
        </button>
      </div>
    </div>
  );
}
