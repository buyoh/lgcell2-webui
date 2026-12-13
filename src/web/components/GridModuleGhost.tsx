import React from 'react';
import type { PlacementCheck } from '../services/circuitOperations';
import { cx } from '../../lib/class-names';
import {
  GHOST_REASON_CHAR_WIDTH,
  GHOST_REASON_BASELINE,
  GHOST_REASON_GAP,
  GHOST_REASON_HEIGHT,
  MODULE_LABEL_OFFSET,
  MODULE_LABEL_PADDING_X,
  PORT_INDEX_BASELINE,
  PORT_INDEX_INSET_X,
  gridToSvg,
} from '../utils/gridGeometry';
import { moduleBox, type ModulePorts } from '../utils/module-geometry';
import styles from './GridModuleGhost.module.scss';

export interface GridModuleGhostProps {
  ports: ModulePorts;
  check: PlacementCheck;
  /** 箱の上に出す名前（配置では定義名） */
  title: string;
  cellSize: number;
  showLabels: boolean;
}

/**
 * GridModuleGhost — 配置・移動のプレビュー（置いた後の箱）。
 * 置ける: 紫の破線の箱とポート番号。置けない: 赤の破線の箱、違反したセルの塗り、箱の下に理由。
 * クリックを妨げない（pointer-events: none）。読み上げない（置けない理由は ErrorPopup でも伝える）
 */
export function GridModuleGhost({
  ports,
  check,
  title,
  cellSize,
  showLabels,
}: GridModuleGhostProps): React.ReactNode {
  const box = moduleBox(ports);
  if (!box) return null;
  const topLeft = gridToSvg(box.minX, box.minY, cellSize);
  const width = (box.maxX - box.minX + 1) * cellSize;
  const height = (box.maxY - box.minY + 1) * cellSize;
  const state = check.ok ? 'valid' : 'invalid';
  const cellRect = (
    [x, y]: [number, number],
    className: string | undefined
  ) => {
    const p = gridToSvg(x, y, cellSize);
    return (
      <rect
        key={`${className}-${x},${y}`}
        x={p.x}
        y={p.y}
        width={cellSize}
        height={cellSize}
        className={className}
      />
    );
  };

  return (
    <g
      className={cx(styles.ghost, check.ok ? styles.valid : styles.invalid)}
      data-ghost-state={state}
      aria-hidden="true"
      pointerEvents="none"
    >
      {[...ports.in, ...ports.out].map((p) => cellRect(p, styles.port))}
      {!check.ok && check.cells.map((c) => cellRect([c.x, c.y], styles.bad))}
      <rect
        x={topLeft.x}
        y={topLeft.y}
        width={width}
        height={height}
        className={styles.box}
      />
      {showLabels &&
        ports.in.map(([x, y], i) => {
          const p = gridToSvg(x, y, cellSize);
          return (
            <text
              key={`in-${i}`}
              x={p.x + PORT_INDEX_INSET_X}
              y={p.y + PORT_INDEX_BASELINE}
              className={styles.index}
            >
              {i}
            </text>
          );
        })}
      {showLabels &&
        ports.out.map(([x, y], i) => {
          const p = gridToSvg(x, y, cellSize);
          return (
            <text
              key={`out-${i}`}
              x={p.x + cellSize - PORT_INDEX_INSET_X}
              y={p.y + PORT_INDEX_BASELINE}
              textAnchor="end"
              className={styles.index}
            >
              {i}
            </text>
          );
        })}
      <text
        x={topLeft.x}
        y={topLeft.y + MODULE_LABEL_OFFSET}
        className={styles.title}
      >
        {title}
      </text>
      {!check.ok && (
        <>
          <rect
            x={topLeft.x}
            y={topLeft.y + height + GHOST_REASON_GAP}
            width={
              check.reason.length * GHOST_REASON_CHAR_WIDTH +
              MODULE_LABEL_PADDING_X * 2
            }
            height={GHOST_REASON_HEIGHT}
            className={styles.reasonBg}
          />
          <text
            x={topLeft.x + MODULE_LABEL_PADDING_X}
            y={topLeft.y + height + GHOST_REASON_GAP + GHOST_REASON_BASELINE}
            className={styles.reason}
          >
            {check.reason}
          </text>
        </>
      )}
    </g>
  );
}
