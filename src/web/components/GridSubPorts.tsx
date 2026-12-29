import React from 'react';
import type { SubPorts } from '../types/circuit';
import { cx } from '../../lib/class-names';
import {
  SUB_PORT_LABEL_OFFSET,
  cellCenter,
  gridToSvg,
} from '../utils/gridGeometry';
import styles from './GridSubPorts.module.scss';

export interface GridSubPortsProps {
  subPorts: SubPorts;
  cellSize: number;
  showLabels: boolean;
}

/** GridSubPorts — サブ回路のポート端子マーカーを描画するコンポーネント。ポートの対応は配列の添字で決まるので、in0 / out1 のように添字を出す */
export const GridSubPorts = React.memo(function GridSubPorts({
  subPorts,
  cellSize,
  showLabels,
}: GridSubPortsProps): React.ReactNode {
  return (
    <>
      {subPorts.inputPorts.map((port, i) => {
        const { x, y } = gridToSvg(port.x, port.y, cellSize);
        const { cx: centerX, cy: centerY } = cellCenter(
          port.x,
          port.y,
          cellSize
        );
        return (
          <g key={`sub-input-${i}`}>
            <rect
              x={x}
              y={y}
              width={cellSize}
              height={cellSize}
              className={cx(styles.port, styles.input)}
              data-sub-port="input"
              pointerEvents="none"
            />
            {showLabels && (
              <text
                x={centerX}
                y={centerY + SUB_PORT_LABEL_OFFSET}
                textAnchor="middle"
                className={cx(styles.label, styles.input)}
              >
                {`in${i}`}
              </text>
            )}
          </g>
        );
      })}
      {subPorts.outputPorts.map((port, i) => {
        const { x, y } = gridToSvg(port.x, port.y, cellSize);
        const { cx: centerX, cy: centerY } = cellCenter(
          port.x,
          port.y,
          cellSize
        );
        return (
          <g key={`sub-output-${i}`}>
            <rect
              x={x}
              y={y}
              width={cellSize}
              height={cellSize}
              className={cx(styles.port, styles.output)}
              data-sub-port="output"
              pointerEvents="none"
            />
            {showLabels && (
              <text
                x={centerX}
                y={centerY + SUB_PORT_LABEL_OFFSET}
                textAnchor="middle"
                className={cx(styles.label, styles.output)}
              >
                {`out${i}`}
              </text>
            )}
          </g>
        );
      })}
    </>
  );
});
