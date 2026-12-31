import type { CircuitJson, ConsoleJson } from 'lgcell2-core';
import type { GridBounds } from '../types/circuit';
import type {
  ConsoleComponentOf,
  ConsoleComponentType,
  ConsoleLightShape,
  ConsoleTarget,
} from '../types/console';
import { MAX_WINDOW_CELLS, type Vec2 } from './console-geometry';
import type { TargetRole } from './console-targets';

/*
 * コンソール部品の種類ごとの定義のうち、画面に依存しないもの（操作・検証も使う）。
 * 描画・Inspector の項目は components/console-kind-views.tsx の網羅的な switch に置く。
 * 写像型 { [T in ConsoleComponentType]: … } なので、core が種類を足すと型エラーで不足に気付ける
 */

/** 部品を作るときに使える情報 */
export interface ConsoleKindContext {
  project: CircuitJson;
  /** 参照先の候補（listTargets の結果） */
  targets: Record<TargetRole, ConsoleTarget[]>;
  /** 足す先のコンソール */
  layout: ConsoleJson;
  /** Main 回路の範囲。セルがなければ null（呼び出し側が parseCircuit で求めて渡す） */
  mainBounds: GridBounds | null;
}

/** 部品の JSON のうち、位置・大きさを除く部分 */
export type ConsoleComponentBody<T extends ConsoleComponentType> = Omit<
  ConsoleComponentOf<T>,
  'pos' | 'size'
>;

export interface ConsoleKindDef<T extends ConsoleComponentType> {
  /** パレット・Inspector・問題の文言の表示名 */
  label: string;
  /** 追加したときの大きさ（コンソールの単位） */
  defaultSize: Vec2;
  /** 参照先の役割。参照先を持たない部品は null */
  targetRole: TargetRole | null;
  /** 追加するときの部品の JSON（位置・大きさを除く）。作れないなら理由 */
  create(
    ctx: ConsoleKindContext
  ): ConsoleComponentBody<T> | { disabledReason: string };
  /** 種類固有の幾何の検証。問題があれば core のエラーコード。共通の矩形・参照先の検証は validator が行う */
  validateShape?(component: ConsoleComponentOf<T>): string | null;
}

/** 参照先を指す JSON の部分（instance が空ならキーを作らない。core の出力と同じ形を保つ） */
export function targetFields(target: ConsoleTarget): {
  target: [number, number];
  instance?: string;
} {
  return {
    target: [target.target[0], target.target[1]],
    ...(target.instance !== '' && { instance: target.instance }),
  };
}

/** このコンソールでまだ使っていない候補を優先して、先頭の候補を選ぶ */
function pickTarget(
  candidates: ConsoleTarget[],
  layout: ConsoleJson,
  type: 'button' | 'light'
): ConsoleTarget | undefined {
  const used = new Set(
    (layout.components ?? []).flatMap((c) =>
      c.type === type
        ? [`${c.instance ?? ''}|${c.target[0]},${c.target[1]}`]
        : []
    )
  );
  return (
    candidates.find(
      (t) => !used.has(`${t.instance}|${t.target[0]},${t.target[1]}`)
    ) ?? candidates[0]
  );
}

/** 新しいウィンドウの領域の既定値（セルがないとき） */
const DEFAULT_REGION = { min: [0, 0] as Vec2, max: [3, 3] as Vec2 };

/** Main 回路の範囲を映す領域。MAX_WINDOW_CELLS を超えるなら左上からその範囲に縮める */
export function defaultWindowRegion(bounds: GridBounds | null): {
  min: Vec2;
  max: Vec2;
} {
  if (!bounds)
    return { min: [...DEFAULT_REGION.min], max: [...DEFAULT_REGION.max] };
  const side = Math.floor(Math.sqrt(MAX_WINDOW_CELLS));
  const cols = Math.min(bounds.maxX - bounds.minX + 1, side);
  const rows = Math.min(
    bounds.maxY - bounds.minY + 1,
    Math.floor(MAX_WINDOW_CELLS / cols)
  );
  return {
    min: [bounds.minX, bounds.minY],
    max: [bounds.minX + cols - 1, bounds.minY + rows - 1],
  };
}

export const CONSOLE_KIND_DEFS: {
  [T in ConsoleComponentType]: ConsoleKindDef<T>;
} = {
  button: {
    label: 'ボタン',
    defaultSize: [2, 2],
    targetRole: 'button',
    create(ctx) {
      const target = pickTarget(ctx.targets.button, ctx.layout, 'button');
      if (!target) return { disabledReason: '回路にボタンがありません' };
      return { type: 'button', ...targetFields(target) };
    },
  },
  light: {
    label: 'ライト',
    defaultSize: [1, 1],
    targetRole: 'light',
    create(ctx) {
      const target = pickTarget(ctx.targets.light, ctx.layout, 'light');
      if (!target) return { disabledReason: '回路にライトがありません' };
      return { type: 'light', ...targetFields(target) };
    },
  },
  window: {
    label: 'ウィンドウ',
    defaultSize: [6, 4],
    targetRole: null,
    create(ctx) {
      return { type: 'window', region: defaultWindowRegion(ctx.mainBounds) };
    },
    validateShape(component) {
      const { min, max } = component.region;
      return min[0] > max[0] || min[1] > max[1]
        ? 'invalid-console-window-region'
        : null;
    },
  },
};

/**
 * ライトの形の一覧。Inspector の選択肢の順（CONSOLE_COMPONENT_TYPES と同じく配列で持つ）。
 * 型では網羅を確かめないので、形を足したら LIGHT_SHAPE_LABEL の型エラーに合わせてここにも足す（漏れると円で描かれ、選べない）
 */
export const CONSOLE_LIGHT_SHAPES: readonly ConsoleLightShape[] = [
  'circle',
  'rect',
];

/** shape を省略したライトの形（core の仕様: 省略・null は circle） */
export const DEFAULT_CONSOLE_LIGHT_SHAPE: ConsoleLightShape = 'circle';

/**
 * ライトの形。省略・null・未知の値は既定の形。
 * 生成物の型は null を許さないが、core の仕様は null を受け付け、webui は読み込んだ JSON をそのまま持つので null がありうる。
 * 未知の値は本番では core の fromJson が読み込み時に拒否するが、テストの ProjectFileParserStub・古い生成物では届きうるので、
 * 描画を壊さないよう既定の形にする（形は描画だけに使うので、検証の問題にはしない）
 */
export function lightShapeOf(
  component: ConsoleComponentOf<'light'>
): ConsoleLightShape {
  const shape: unknown = component.shape;
  return (
    CONSOLE_LIGHT_SHAPES.find((s) => s === shape) ?? DEFAULT_CONSOLE_LIGHT_SHAPE
  );
}

/** パレットに並べる順 */
export const CONSOLE_COMPONENT_TYPES: readonly ConsoleComponentType[] = [
  'button',
  'light',
  'window',
];

/** 部品の表示名（「#2 ボタン」）。ラベルがあれば添える（「#2 ボタン A」） */
export function describeComponent(
  index: number,
  component: { type: ConsoleComponentType; label?: string }
): string {
  const base = `#${index} ${CONSOLE_KIND_DEFS[component.type].label}`;
  return component.label ? `${base} ${component.label}` : base;
}
