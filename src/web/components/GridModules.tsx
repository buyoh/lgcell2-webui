import React from 'react';
import type { ModuleRect } from '../types/circuit';
import { MODULE_LABEL_OFFSET, gridToSvg } from '../utils/gridGeometry';
import styles from './GridModules.module.scss';

export interface GridModulesProps {
  modules: ModuleRect[];
  cellSize: number;
  showLabels: boolean;
}

/** GridModules — モジュール境界の矩形を描画するコンポーネント */
export function GridModules({
  modules,
  cellSize,
  showLabels,
}: GridModulesProps): React.ReactNode {
  return (
    <>
      {modules.map((mod, i) => {
        const allPorts = [...mod.inputPorts, ...mod.outputPorts];
        if (allPorts.length === 0) return null;
        const xs = allPorts.map((p) => p.x);
        const ys = allPorts.map((p) => p.y);
        const modMinX = Math.min(...xs);
        const modMaxX = Math.max(...xs);
        const modMinY = Math.min(...ys);
        const modMaxY = Math.max(...ys);
        const topLeft = gridToSvg(modMinX, modMinY, cellSize);
        const rectW = (modMaxX - modMinX + 1) * cellSize;
        const rectH = (modMaxY - modMinY + 1) * cellSize;
        return (
          <g key={`module-${i}`}>
            <rect
              x={topLeft.x}
              y={topLeft.y}
              width={rectW}
              height={rectH}
              className={styles.boundary}
              pointerEvents="none"
            />
            {showLabels && (
              <text
                x={topLeft.x + rectW / 2}
                y={topLeft.y + MODULE_LABEL_OFFSET}
                textAnchor="middle"
                className={styles.label}
              >
                {mod.subCircuit}
              </text>
            )}
          </g>
        );
      })}
    </>
  );
}
