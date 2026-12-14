import React, { useId } from 'react';
import type { Wire, WireKind } from '../types/circuit';
import { cx } from '../../lib/class-names';
import { ARROW_MARKER, cellCenter } from '../utils/gridGeometry';
import styles from './GridWires.module.scss';

/** ワイヤの極性 → 線・矢頭の配色クラス */
export const WIRE_CLASS = {
  positive: { line: styles.positive, arrow: styles.arrowPositive },
  negative: { line: styles.negative, arrow: styles.arrowNegative },
} satisfies Record<
  WireKind,
  { line: string | undefined; arrow: string | undefined }
>;

export interface GridWiresProps {
  wires: Wire[];
  cellSize: number;
}

/** ArrowMarker — ワイヤの終端に付ける矢頭の定義（貼り付けのゴーストでも使う） */
export function ArrowMarker({
  id,
  className,
}: {
  id: string;
  className: string | undefined;
}): React.ReactNode {
  const { width, height, refX, refY } = ARROW_MARKER;
  return (
    <marker
      id={id}
      markerWidth={width}
      markerHeight={height}
      refX={refX}
      refY={refY}
      orient="auto"
      markerUnits="userSpaceOnUse"
    >
      <polygon
        points={`0 0, ${width} ${height / 2}, 0 ${height}`}
        className={className}
      />
    </marker>
  );
}

/** GridWires — 回路のワイヤ（矢印）と、その矢頭マーカーを描画するコンポーネント */
export function GridWires({
  wires,
  cellSize,
}: GridWiresProps): React.ReactNode {
  // バグ修正: 旧実装はマーカー ID が固定（arrow-positive / arrow-negative）で、
  // グリッドが複数描画されると document 内で ID が重複していた（HTML として不正）。
  // useId を接頭辞にして一意にする。useId の戻り値に含まれる ':' などは url(#…) 参照で問題を起こしうるため除去する。
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const markerId: Record<WireKind, string> = {
    positive: `${uid}-arrow-positive`,
    negative: `${uid}-arrow-negative`,
  };

  return (
    <>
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
      {wires.map((wire, i) => {
        const src = cellCenter(wire.src.x, wire.src.y, cellSize);
        const dst = cellCenter(wire.dst.x, wire.dst.y, cellSize);

        const dx = dst.cx - src.cx;
        const dy = dst.cy - src.cy;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len === 0) return null;

        const ux = dx / len;
        const uy = dy / len;

        // ワイヤはセル境界から始まり、矢頭の手前で終わる
        const x1 = src.cx + ux * (cellSize / 4);
        const y1 = src.cy + uy * (cellSize / 4);
        const x2 = dst.cx - ux * (cellSize / 4);
        const y2 = dst.cy - uy * (cellSize / 4);

        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            className={cx(styles.wire, WIRE_CLASS[wire.kind].line)}
            markerEnd={`url(#${markerId[wire.kind]})`}
            // ワイヤにはクリックの処理がない。線がポインタを取ると、下のセル・UI パーツ・モジュールの
            // 当たり判定に届かず、SVG まで伝わって矩形選択が始まるため、受けない
            pointerEvents="none"
          />
        );
      })}
    </>
  );
}
