import React from 'react';
import type {
  ButtonKind,
  ButtonStateMap,
  CellStateMap,
  Pos,
  UiPart,
  UiPartKind,
} from '../types/circuit';
import { isButtonKind } from '../services/ui-part-operations';
import { cx } from '../../lib/class-names';
import {
  PART_BUTTON_INSET_RATIO,
  PART_BUTTON_RADIUS_RATIO,
  PART_LABEL_OFFSET,
  PART_LIGHT_RADIUS_RATIO,
  cellCenter,
  gridToSvg,
  posKey,
} from '../utils/gridGeometry';
import { BUTTON_ABBREVIATION, UI_PART_LABEL } from './ui-part-labels';
import { pressHandlers } from './press-handlers';
import type { PartDrag } from '../hooks/useGridInteraction';
import styles from './GridParts.module.scss';

/** UI パーツの種類 → 配色クラス */
export const PART_KIND_CLASS: Record<UiPartKind, string | undefined> = {
  toggle_btn: styles.toggle,
  pulse_btn: styles.pulse,
  push_btn: styles.push,
  cell_light: styles.lamp,
};

export interface GridPartsProps {
  parts: UiPart[];
  cellStates: CellStateMap;
  cellSize: number;
  showLabels: boolean;
  /** ボタンの値の表示。省略時は空 */
  buttonStates?: ButtonStateMap;
  /** 押す・離す。View モードのときだけ渡す。省略時はボタンを操作できない */
  onButtonPress?: (pos: Pos) => void;
  onButtonRelease?: (pos: Pos) => void;
  /**
   * パーツの mousedown（ドラッグで動かす）。View モードで編集できるときだけ渡す。
   * 操作できるボタン（シミュレーション中）は押す操作を優先し、ドラッグしない
   */
  onPartMouseDown?: (
    kind: UiPartKind,
    pos: Pos,
    event: React.MouseEvent
  ) => void;
  /** ドラッグ中のパーツ（種類・元のセル）と移動量。動かした先に描く */
  drag?: PartDrag | null;
}

/** ドラッグで動かすパーツの当たり判定の props。onPartMouseDown がなければ、下のセルの当たり判定に通す */
function dragProps<T extends SVGElement>(
  kind: UiPartKind,
  pos: Pos,
  onPartMouseDown: GridPartsProps['onPartMouseDown']
): React.SVGProps<T> & { 'data-part-draggable'?: string } {
  if (!onPartMouseDown) return { pointerEvents: 'none' };
  return {
    'data-part-draggable': '',
    className: styles.draggable,
    onMouseDown: (e) => onPartMouseDown(kind, pos, e),
  };
}

/** ドラッグ中ならパーツを描く位置（動かした先） */
function displayPos(
  kind: UiPartKind,
  pos: Pos,
  drag: GridPartsProps['drag']
): Pos {
  if (
    !drag ||
    drag.kind !== kind ||
    drag.pos.x !== pos.x ||
    drag.pos.y !== pos.y
  ) {
    return pos;
  }
  return { x: pos.x + drag.delta.x, y: pos.y + drag.delta.y };
}

interface ButtonProps {
  kind: ButtonKind;
  pos: Pos;
  /** 描く位置（ドラッグ中は動かした先）。省略時は pos */
  at?: Pos;
  cellSize: number;
  showLabels: boolean;
  pressed: boolean;
  onPress?: (pos: Pos) => void;
  onRelease?: (pos: Pos) => void;
  onPartMouseDown?: GridPartsProps['onPartMouseDown'];
}

/** 1 つのボタン。onPress があれば操作できる（role="button"・ポインタ・キーボード） */
function PartButton({
  kind,
  pos,
  at = pos,
  cellSize,
  showLabels,
  pressed,
  onPress,
  onRelease,
  onPartMouseDown,
}: ButtonProps): React.ReactNode {
  const { x, y } = gridToSvg(at.x, at.y, cellSize);
  const { cx: centerX, cy: centerY } = cellCenter(at.x, at.y, cellSize);
  const inset = cellSize * PART_BUTTON_INSET_RATIO;
  const radius = cellSize * PART_BUTTON_RADIUS_RATIO;
  const label = `${UI_PART_LABEL[kind]} button (${pos.x}, ${pos.y})`;
  const operable = onPress !== undefined;
  const release = () => onRelease?.(pos);

  const interaction: React.SVGProps<SVGGElement> = operable
    ? {
        role: 'button',
        tabIndex: 0,
        'aria-label': label,
        'aria-pressed': kind === 'pulse_btn' ? undefined : pressed,
        ...pressHandlers(() => onPress(pos), release),
      }
    : dragProps<SVGGElement>(kind, pos, onPartMouseDown);

  return (
    <g
      data-part={kind}
      data-part-pos={`${pos.x},${pos.y}`}
      data-pressed={pressed ? 'true' : undefined}
      {...interaction}
      className={cx(operable && styles.operable, interaction.className)}
    >
      <title>{label}</title>
      <rect
        x={x + inset}
        y={y + inset}
        width={cellSize - inset * 2}
        height={cellSize - inset * 2}
        rx={radius}
        className={cx(
          styles.button,
          PART_KIND_CLASS[kind],
          pressed && styles.pressed
        )}
      />
      {showLabels && (
        <text
          x={centerX}
          y={centerY + PART_LABEL_OFFSET}
          textAnchor="middle"
          className={styles.label}
        >
          {BUTTON_ABBREVIATION[kind]}
        </text>
      )}
    </g>
  );
}

/**
 * GridParts — UI パーツ（ボタン・ライト）を描画するコンポーネント。
 * 操作できるボタンと、ドラッグで動かせるパーツだけがポインタのイベントを受け、それ以外は下のセルの当たり判定に通す
 */
export const GridParts = React.memo(function GridParts({
  parts,
  cellStates,
  cellSize,
  showLabels,
  buttonStates,
  onButtonPress,
  onButtonRelease,
  onPartMouseDown,
  drag = null,
}: GridPartsProps): React.ReactNode {
  const buttons = parts.filter((p): p is UiPart & { kind: ButtonKind } =>
    isButtonKind(p.kind)
  );
  const lights = parts.filter((p) => p.kind === 'cell_light');

  return (
    <>
      {buttons.map((part) => {
        const key = posKey(part.pos.x, part.pos.y);
        const state = buttonStates?.get(key);
        // シミュレーション中に種類を置き換えたボタンは、動いているシミュレータと種類が食い違うので操作させない
        const operable =
          onButtonPress !== undefined && state?.kind === part.kind;
        return (
          <PartButton
            key={`button-${key}`}
            kind={part.kind}
            pos={part.pos}
            cellSize={cellSize}
            showLabels={showLabels}
            pressed={state?.value === true}
            onPress={operable ? onButtonPress : undefined}
            onRelease={operable ? onButtonRelease : undefined}
            onPartMouseDown={operable ? undefined : onPartMouseDown}
            at={displayPos(part.kind, part.pos, drag)}
          />
        );
      })}
      {/* 同じセルにボタンとライトがあれば、ボタンの上にライトを描く */}
      {lights.map((part) => {
        const key = posKey(part.pos.x, part.pos.y);
        const lit = cellStates.get(key) === true;
        const at = displayPos(part.kind, part.pos, drag);
        const { cx: centerX, cy: centerY } = cellCenter(at.x, at.y, cellSize);
        const hit = dragProps<SVGCircleElement>(
          part.kind,
          part.pos,
          onPartMouseDown
        );
        return (
          <circle
            key={`light-${key}`}
            cx={centerX}
            cy={centerY}
            r={cellSize * PART_LIGHT_RADIUS_RATIO}
            data-part="cell_light"
            data-part-pos={`${part.pos.x},${part.pos.y}`}
            data-lit={lit ? 'true' : 'false'}
            {...hit}
            className={cx(styles.lamp, lit && styles.lit, hit.className)}
          >
            <title>{`${UI_PART_LABEL.cell_light} (${part.pos.x}, ${part.pos.y})`}</title>
          </circle>
        );
      })}
    </>
  );
});
