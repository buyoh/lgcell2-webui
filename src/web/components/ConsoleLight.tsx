import React from 'react';
import type { ConsoleComponentOf } from '../types/console';
import type { ConsoleComponentDisplay } from '../services/console-display';
import { cx } from '../../lib/class-names';
import { COLOR3_NAME } from '../utils/color3-light';
import {
  CONSOLE_LIGHT_RADIUS_RATIO,
  labelFontSize,
} from '../utils/console-geometry';
import { color3Classes, lampClass, type LampClasses } from './console-lamp';
import styles from './ConsoleLight.module.scss';

/** ライトの灯りの配色クラス */
export const CONSOLE_LIGHT_LAMP_CLASSES: LampClasses = {
  off: styles.off,
  on: styles.on,
  color3: color3Classes(styles),
};

export interface ConsoleLightProps {
  component: ConsoleComponentOf<'light'>;
  display: Extract<ConsoleComponentDisplay, { type: 'light' }>;
  scale: number;
  hatchId: string;
  frameProps: React.SVGProps<SVGGElement>;
  name: string;
}

/** 灯りの状態の文言（aria-label・title） */
function lampText(
  display: Extract<ConsoleComponentDisplay, { type: 'light' }>
): string {
  if (display.dangling) return '参照先がありません';
  const lamp = display.lamp;
  if (lamp.type === 'color3') {
    return lamp.index === null ? '値なし' : COLOR3_NAME[lamp.index];
  }
  return lamp.on === null ? '値なし' : lamp.on ? '点灯' : '消灯';
}

/** ConsoleLight — コンソールライト。矩形に内接する円。ラベルは上辺の外側（収まらなければ内側）に描く */
export function ConsoleLight({
  component,
  display,
  scale,
  hatchId,
  frameProps,
  name,
}: ConsoleLightProps): React.ReactNode {
  const [x, y] = component.pos;
  const [w, h] = component.size;
  const r = (Math.min(w, h) / 2) * CONSOLE_LIGHT_RADIUS_RATIO;
  const fontSize = labelFontSize(h, scale);
  const text = `${name}: ${lampText(display)}`;
  const outside = y >= fontSize;
  const lit =
    display.lamp.type === 'binary' && display.lamp.on === true
      ? 'true'
      : 'false';

  return (
    <g
      {...frameProps}
      role="img"
      aria-label={text}
      data-lit={lit}
      data-color3={
        display.lamp.type === 'color3' && display.lamp.index !== null
          ? display.lamp.index
          : undefined
      }
    >
      <title>{[text, ...display.problems].join('\n')}</title>
      <rect x={x} y={y} width={w} height={h} className={styles.area} />
      <circle
        cx={x + w / 2}
        cy={y + h / 2}
        r={r}
        className={cx(
          styles.lamp,
          lampClass(CONSOLE_LIGHT_LAMP_CLASSES, display.lamp)
        )}
      />
      {display.dangling && (
        <circle
          cx={x + w / 2}
          cy={y + h / 2}
          r={r}
          fill={`url(#${hatchId})`}
          pointerEvents="none"
        />
      )}
      {component.label && (
        <text
          x={x + w / 2}
          y={outside ? y - fontSize * 0.2 : y + fontSize}
          textAnchor="middle"
          fontSize={fontSize}
          className={styles.label}
        >
          {component.label}
        </text>
      )}
    </g>
  );
}
