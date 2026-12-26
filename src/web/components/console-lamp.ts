import type { Color3Index } from '../utils/color3-light';
import type { ConsoleLamp } from '../services/console-display';

/** 灯りの配色クラスの対応表の形（ボタン・ライトがそれぞれの CSS Modules から作る） */
export interface LampClasses {
  off: string | undefined;
  on: string | undefined;
  color3: Record<Color3Index, string | undefined>;
}

/** 灯り → 配色クラス。値なし（停止中・読めないセル）は消灯の色 */
export function lampClass(
  classes: LampClasses,
  lamp: ConsoleLamp
): string | undefined {
  if (lamp.type === 'color3') {
    return lamp.index === null ? classes.off : classes.color3[lamp.index];
  }
  return lamp.on ? classes.on : classes.off;
}

/** CSS Modules の color3 の 8 クラスを、色の番号の対応表にする */
export function color3Classes(
  styles: Readonly<Record<string, string>>
): Record<Color3Index, string | undefined> {
  return {
    0: styles.color3Black,
    1: styles.color3Blue,
    2: styles.color3Green,
    3: styles.color3Cyan,
    4: styles.color3Red,
    5: styles.color3Magenta,
    6: styles.color3Yellow,
    7: styles.color3White,
  };
}

/** 灯りの状態のデータ属性の値（テスト・デバッグ用）。on / off / none（値なし）/ color3-N */
export function lampData(lamp: ConsoleLamp): string {
  if (lamp.type === 'color3') {
    return lamp.index === null ? 'none' : `color3-${lamp.index}`;
  }
  return lamp.on === null ? 'none' : lamp.on ? 'on' : 'off';
}
