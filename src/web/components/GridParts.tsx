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
}

/** 押す・離すのキー */
function isActivationKey(key: string): boolean {
  return key === 'Enter' || key === ' ';
}

interface ButtonProps {
  kind: ButtonKind;
  pos: Pos;
  cellSize: number;
  showLabels: boolean;
  pressed: boolean;
  onPress?: (pos: Pos) => void;
  onRelease?: (pos: Pos) => void;
}

/** 1 つのボタン。onPress があれば操作できる（role="button"・ポインタ・キーボード） */
function PartButton({
  kind,
  pos,
  cellSize,
  showLabels,
  pressed,
  onPress,
  onRelease,
}: ButtonProps): React.ReactNode {
  const { x, y } = gridToSvg(pos.x, pos.y, cellSize);
  const { cx: centerX, cy: centerY } = cellCenter(pos.x, pos.y, cellSize);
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
        onPointerDown: (e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          // jsdom には setPointerCapture がない
          e.currentTarget.setPointerCapture?.(e.pointerId);
          onPress(pos);
        },
        onPointerUp: release,
        onPointerCancel: release,
        onLostPointerCapture: release,
        // 左ボタンの mousedown を、View モードの矩形選択（SVG の mousedown）・左ボタンのパン
        // （Shift+左・Space+左など、キーマップ次第）・選択の解除（SVG の click）に流さない。
        // 中ボタンは止めない（ボタンの上で始めた中ボタンのドラッグも、コンテナのパンに届ける）
        onMouseDown: (e) => {
          if (e.button === 0) e.stopPropagation();
        },
        onClick: (e) => e.stopPropagation(),
        onKeyDown: (e) => {
          if (!isActivationKey(e.key)) return;
          e.preventDefault(); // Space によるスクロールを防ぐ
          e.stopPropagation();
          if (!e.repeat) onPress(pos);
        },
        onKeyUp: (e) => {
          if (!isActivationKey(e.key)) return;
          e.stopPropagation();
          release();
        },
        // キーを押したままフォーカスが移ると keyup が届かず、push が true のまま残るため
        onBlur: release,
      }
    : { pointerEvents: 'none' };

  return (
    <g
      data-part={kind}
      data-part-pos={`${pos.x},${pos.y}`}
      data-pressed={pressed ? 'true' : undefined}
      className={cx(operable && styles.operable)}
      {...interaction}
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
 * 操作できるボタンだけがポインタのイベントを受け、それ以外は下のセルの当たり判定に通す
 */
export function GridParts({
  parts,
  cellStates,
  cellSize,
  showLabels,
  buttonStates,
  onButtonPress,
  onButtonRelease,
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
          />
        );
      })}
      {/* 同じセルにボタンとライトがあれば、ボタンの上にライトを描く */}
      {lights.map((part) => {
        const key = posKey(part.pos.x, part.pos.y);
        const lit = cellStates.get(key) === true;
        const { cx: centerX, cy: centerY } = cellCenter(
          part.pos.x,
          part.pos.y,
          cellSize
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
            className={cx(styles.lamp, lit && styles.lit)}
            pointerEvents="none"
          >
            <title>{`${UI_PART_LABEL.cell_light} (${part.pos.x}, ${part.pos.y})`}</title>
          </circle>
        );
      })}
    </>
  );
}
