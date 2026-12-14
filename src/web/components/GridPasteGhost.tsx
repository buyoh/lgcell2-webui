import React, { useId } from 'react';
import type { PastePlan } from '../services/circuitOperations';
import type { WireKind } from '../types/circuit';
import { cx } from '../../lib/class-names';
import {
  GHOST_REASON_BASELINE,
  GHOST_REASON_CHAR_WIDTH,
  GHOST_REASON_GAP,
  GHOST_REASON_HEIGHT,
  MODULE_LABEL_PADDING_X,
  cellCenter,
  gridToSvg,
} from '../utils/gridGeometry';
import { ArrowMarker, WIRE_CLASS } from './GridWires';
import styles from './GridPasteGhost.module.scss';

export interface GridPasteGhostProps {
  /** 表示する位置で計算済みの貼り付け（ドラッグ中のずれを含む） */
  plan: PastePlan;
  cellSize: number;
}

/**
 * GridPasteGhost — 浮かせた貼り付けのゴースト。
 * 外接矩形の破線の枠（中全体がドラッグの当たり判定 data-paste-area）、セル・ワイヤの破線を描く。
 * 置けないときは枠を赤くし、重なるセルを塗り、枠の下に理由を出す（GridModuleGhost と同じ見た目の規則）
 */
export function GridPasteGhost({
  plan,
  cellSize,
}: GridPasteGhostProps): React.ReactNode {
  const { bounds, check } = plan;
  // ワイヤの色分けは GridWires と同じ規則。マーカー ID は GridWires と同じく useId で一意にする
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const markerId: Record<WireKind, string> = {
    positive: `${uid}-paste-arrow-positive`,
    negative: `${uid}-paste-arrow-negative`,
  };
  const topLeft = gridToSvg(bounds.minX, bounds.minY, cellSize);
  const width = (bounds.maxX - bounds.minX + 1) * cellSize;
  const height = (bounds.maxY - bounds.minY + 1) * cellSize;

  return (
    <g
      className={check.ok ? styles.valid : styles.invalid}
      data-paste-ghost={check.ok ? 'valid' : 'invalid'}
      aria-hidden="true"
    >
      <defs>
        <ArrowMarker
          id={markerId.positive}
          className={WIRE_CLASS.positive.arrow}
        />
        <ArrowMarker
          id={markerId.negative}
          className={WIRE_CLASS.negative.arrow}
        />
      </defs>
      <rect
        x={topLeft.x}
        y={topLeft.y}
        width={width}
        height={height}
        className={styles.area}
        data-paste-area=""
      />
      {plan.cells.map((c) => {
        const p = gridToSvg(c.x, c.y, cellSize);
        return (
          <rect
            key={`${c.x},${c.y}`}
            x={p.x}
            y={p.y}
            width={cellSize}
            height={cellSize}
            className={styles.cell}
            data-paste-cell={`${c.x},${c.y}`}
          />
        );
      })}
      {!check.ok &&
        check.cells.map((c) => {
          const p = gridToSvg(c.x, c.y, cellSize);
          return (
            <rect
              key={`bad-${c.x},${c.y}`}
              x={p.x}
              y={p.y}
              width={cellSize}
              height={cellSize}
              className={styles.bad}
            />
          );
        })}
      {plan.wires.map((w, i) => {
        const src = cellCenter(w.src[0], w.src[1], cellSize);
        const dst = cellCenter(w.dst[0], w.dst[1], cellSize);
        const dx = dst.cx - src.cx;
        const dy = dst.cy - src.cy;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len === 0) return null;
        const ux = dx / len;
        const uy = dy / len;
        return (
          <line
            key={i}
            x1={src.cx + ux * (cellSize / 4)}
            y1={src.cy + uy * (cellSize / 4)}
            x2={dst.cx - ux * (cellSize / 4)}
            y2={dst.cy - uy * (cellSize / 4)}
            className={cx(styles.wire, WIRE_CLASS[w.kind].line)}
            markerEnd={`url(#${markerId[w.kind]})`}
          />
        );
      })}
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
