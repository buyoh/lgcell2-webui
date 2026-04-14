import React from 'react';
import type { CircuitRef, SubCircuitRef } from '../types/circuit';
import { circuitRefDisplayName, circuitRefEquals } from '../types/circuit';
import './styles/circuitListSidebar.scss';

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
  return (
    <div className="circuit-list-sidebar">
      <div className="circuit-list-sidebar__header">Circuits</div>
      <ul className="circuit-list-sidebar__list">
        {circuitRefs.map((ref) => {
          const isActive =
            activeCircuitRef !== null &&
            circuitRefEquals(ref, activeCircuitRef);
          const isOpen = openCircuitRefs.some((o) => circuitRefEquals(o, ref));
          const displayName = circuitRefDisplayName(ref);
          return (
            <li
              key={ref.main ? '__main__' : ref.id}
              className={
                'circuit-list-sidebar__item' +
                (ref.main ? ' circuit-list-sidebar__item--main' : '') +
                (isActive ? ' circuit-list-sidebar__item--active' : '')
              }
              onClick={() => onCircuitSelect(ref)}
            >
              <span className="circuit-list-sidebar__item-name">
                {ref.main ? '★ ' : ''}
                {displayName}
              </span>
              {isOpen && (
                <span className="circuit-list-sidebar__item-open-indicator">
                  ●
                </span>
              )}
              {!ref.main && (
                <span
                  className="circuit-list-sidebar__item-delete"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSubCircuit(ref as SubCircuitRef);
                  }}
                >
                  ×
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <button className="circuit-list-sidebar__add" onClick={onAddSubCircuit}>
        + 追加
      </button>
    </div>
  );
}
