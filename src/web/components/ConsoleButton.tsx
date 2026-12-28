import React from 'react';
import type { ConsoleComponentOf } from '../types/console';
import type { ButtonKind, ButtonRef } from '../types/circuit';
import type { ConsoleComponentDisplay } from '../services/console-display';
import { cx } from '../../lib/class-names';
import {
  CONSOLE_BUTTON_RADIUS_RATIO,
  CONSOLE_FOCUS_RING_OFFSET_PX,
  labelFontSize,
} from '../utils/console-geometry';
import { pressHandlers } from './press-handlers';
import { BUTTON_ABBREVIATION, UI_PART_LABEL } from './ui-part-labels';
import {
  color3Classes,
  lampClass,
  lampData,
  type LampClasses,
} from './console-lamp';
import styles from './ConsoleButton.module.scss';

/** 参照先のボタンの種類 → 枠線のクラス（グリッドの UI パーツと同じく実線 / 破線 / 太線で区別する） */
export const CONSOLE_BUTTON_KIND_CLASS: Record<ButtonKind, string | undefined> =
  {
    toggle_btn: styles.toggle,
    pulse_btn: styles.pulse,
    push_btn: styles.push,
  };

/** ボタンの灯りの配色クラス */
export const CONSOLE_BUTTON_LAMP_CLASSES: LampClasses = {
  off: styles.off,
  on: styles.on,
  color3: color3Classes(styles),
};

export interface ConsoleButtonProps {
  component: ConsoleComponentOf<'button'>;
  display: Extract<ConsoleComponentDisplay, { type: 'button' }>;
  /** 操作モードか（編集モードではクリックは選択になる） */
  operate: boolean;
  scale: number;
  hatchId: string;
  /** 外側の要素に付ける props（データ属性・編集モードのポインタの処理）。ConsoleView が渡す */
  frameProps: React.SVGProps<SVGGElement>;
  /** アクセシブルな名前（「#0 ボタン A」） */
  name: string;
  onPress?: (ref: ButtonRef) => void;
  onRelease?: (ref: ButtonRef) => void;
}

/** ConsoleButton — コンソールボタン。操作モードで押せれば role="button" とポインタ・キーボードの処理を持つ */
export function ConsoleButton({
  component,
  display,
  operate,
  scale,
  hatchId,
  frameProps,
  name,
  onPress,
  onRelease,
}: ConsoleButtonProps): React.ReactNode {
  const [x, y] = component.pos;
  const [w, h] = component.size;
  const kind = display.buttonKind;
  const press = display.press;
  const fontSize = labelFontSize(h, scale);
  const radius = Math.min(w, h) * CONSOLE_BUTTON_RADIUS_RATIO;
  const ringOffset = CONSOLE_FOCUS_RING_OFFSET_PX / scale;
  const label = kind
    ? `${name}（${UI_PART_LABEL[kind]}）`
    : `${name}（参照先がありません）`;
  const reason = press.operable ? null : press.reason;
  const title = [label, ...display.problems, ...(reason ? [reason] : [])].join(
    '\n'
  );

  let interaction: React.SVGProps<SVGGElement> = {};
  let focusable = false;
  if (operate) {
    if (press.operable && onPress && onRelease) {
      focusable = true;
      const ref = press.ref;
      interaction = {
        role: 'button',
        tabIndex: 0,
        'aria-label': label,
        'aria-pressed': kind === 'pulse_btn' ? undefined : press.pressed,
        className: styles.operable,
        ...pressHandlers(
          () => onPress(ref),
          () => onRelease(ref)
        ),
      };
    } else {
      interaction = {
        role: 'button',
        'aria-label': label,
        'aria-disabled': true,
        className: styles.disabled,
      };
    }
  }

  return (
    <g {...frameProps} {...interaction} data-lamp={lampData(display.lamp)}>
      <title>{title}</title>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={radius}
        className={cx(
          styles.body,
          kind ? CONSOLE_BUTTON_KIND_CLASS[kind] : styles.dangling,
          lampClass(CONSOLE_BUTTON_LAMP_CLASSES, display.lamp)
        )}
      />
      {!kind && (
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          fill={`url(#${hatchId})`}
          pointerEvents="none"
        />
      )}
      <text
        x={x + w / 2}
        y={y + h / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={fontSize}
        className={styles.label}
      >
        {kind ? (component.label ?? '') : '?'}
      </text>
      {kind && (
        <text
          x={x + w - fontSize * 0.3}
          y={y + fontSize * 0.3}
          textAnchor="end"
          dominantBaseline="hanging"
          fontSize={fontSize * 0.6}
          className={styles.abbreviation}
        >
          {BUTTON_ABBREVIATION[kind]}
        </text>
      )}
      {/*
       * バグ修正: フォーカスを受ける <g> にブラウザ既定の outline が描かれ、クリックで大きな楕円が出ていた。
       * 原因: コンソールの SVG は viewBox の 1 単位が数十 px に拡大されるため、outline の太さ・角丸も同じ倍率で拡大される。
       * 解決: 既定の outline を消し（.operable:focus）、:focus-visible のとき（主にキーボードのフォーカス。
       * ブラウザによってはクリックでも成り立つ）、画面の px で太さ・距離を決めたこの矩形をリングとして表示する。
       */}
      {focusable && (
        <rect
          x={x - ringOffset}
          y={y - ringOffset}
          width={w + ringOffset * 2}
          height={h + ringOffset * 2}
          rx={radius + ringOffset}
          className={styles.focusRing}
          pointerEvents="none"
          data-console-focus-ring
        />
      )}
    </g>
  );
}
