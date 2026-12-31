import React from 'react';
import type { ConsoleComponentOf, ConsoleLightShape } from '../types/console';
import type { ConsoleComponentDisplay } from '../services/console-display';
import { cx } from '../../lib/class-names';
import { COLOR3_NAME } from '../utils/color3-light';
import {
  consoleLightGeometry,
  labelFontSize,
  type ConsoleLightGeometry,
} from '../utils/console-geometry';
import { lightShapeOf } from '../utils/console-kind-defs';
import {
  color3Classes,
  lampClass,
  lampData,
  type LampClasses,
} from './console-lamp';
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

/** 灯りの図形の要素に渡す props（灯りと斜線で変える分だけ。SVGProps<SVGElement> は ref の型が合わないので絞る） */
interface LampShapeProps {
  geometry: ConsoleLightGeometry;
  className?: string;
  fill?: string;
  pointerEvents?: 'none';
  /** 灯りだけに付ける形のデータ属性（斜線には付けない） */
  dataShape?: ConsoleLightShape;
}

/** 灯りの図形の要素（circle / rect） */
function LampShape({
  geometry,
  dataShape,
  ...props
}: LampShapeProps): React.ReactNode {
  const data = { 'data-console-light-shape': dataShape };
  return geometry.shape === 'circle' ? (
    <circle
      cx={geometry.cx}
      cy={geometry.cy}
      r={geometry.r}
      {...props}
      {...data}
    />
  ) : (
    <rect
      x={geometry.x}
      y={geometry.y}
      width={geometry.width}
      height={geometry.height}
      {...props}
      {...data}
    />
  );
}

/**
 * ConsoleLight — コンソールライト。部品の矩形の中に shape の形（円 / 長方形）で描く。
 * ラベルは上辺の外側（収まらなければ内側）に描く
 */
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
  const geometry = consoleLightGeometry(
    lightShapeOf(component),
    component.pos,
    component.size
  );
  const fontSize = labelFontSize(h, scale);
  const text = `${name}: ${lampText(display)}`;
  const outside = y >= fontSize;
  return (
    <g
      {...frameProps}
      role="img"
      aria-label={text}
      data-lamp={lampData(display.lamp)}
    >
      <title>{[text, ...display.problems].join('\n')}</title>
      <rect x={x} y={y} width={w} height={h} className={styles.area} />
      <LampShape
        geometry={geometry}
        dataShape={geometry.shape}
        className={cx(
          styles.lamp,
          lampClass(CONSOLE_LIGHT_LAMP_CLASSES, display.lamp)
        )}
      />
      {display.dangling && (
        <LampShape
          geometry={geometry}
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
