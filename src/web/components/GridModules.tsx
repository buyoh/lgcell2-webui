import React from 'react';
import type { ModuleView } from '../types/circuit';
import {
  MODULE_LABEL_OFFSET,
  PORT_INDEX_BASELINE,
  PORT_INDEX_INSET_X,
  gridToSvg,
} from '../utils/gridGeometry';
import styles from './GridModules.module.scss';

export interface GridModulesProps {
  modules: ModuleView[];
  cellSize: number;
  showLabels: boolean;
}

/** GridModules — モジュールの箱を描画するコンポーネント */
export function GridModules({
  modules,
  cellSize,
  showLabels,
}: GridModulesProps): React.ReactNode {
  return (
    <>
      {modules.map((mod) => {
        if (!mod.box) return null;
        const { minX, maxX, minY, maxY } = mod.box;
        const topLeft = gridToSvg(minX, minY, cellSize);
        const rectW = (maxX - minX + 1) * cellSize;
        const rectH = (maxY - minY + 1) * cellSize;
        return (
          <g key={`module-${mod.index}`}>
            <rect
              x={topLeft.x}
              y={topLeft.y}
              width={rectW}
              height={rectH}
              className={styles.boundary}
              pointerEvents="none"
            />
            {showLabels &&
              mod.inputPorts.map((p, i) => {
                const cell = gridToSvg(p.x, p.y, cellSize);
                return (
                  <text
                    key={`in-${i}`}
                    x={cell.x + PORT_INDEX_INSET_X}
                    y={cell.y + PORT_INDEX_BASELINE}
                    className={styles.portIndex}
                    data-port-index={`in${i}`}
                  >
                    {i}
                  </text>
                );
              })}
            {showLabels &&
              mod.outputPorts.map((p, i) => {
                const cell = gridToSvg(p.x, p.y, cellSize);
                return (
                  <text
                    key={`out-${i}`}
                    x={cell.x + cellSize - PORT_INDEX_INSET_X}
                    y={cell.y + PORT_INDEX_BASELINE}
                    textAnchor="end"
                    className={styles.portIndex}
                    data-port-index={`out${i}`}
                  >
                    {i}
                  </text>
                );
              })}
            {showLabels && (
              <text
                x={topLeft.x + rectW / 2}
                y={topLeft.y + MODULE_LABEL_OFFSET}
                textAnchor="middle"
                className={styles.label}
              >
                {mod.def}
              </text>
            )}
          </g>
        );
      })}
    </>
  );
}
