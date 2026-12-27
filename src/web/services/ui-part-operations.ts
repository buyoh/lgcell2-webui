import type { CircuitJson, ComponentJson } from 'lgcell2-core';
import type {
  ButtonKind,
  Pos,
  UiPart,
  UiPartJson,
  UiPartKind,
} from '../types/circuit';
import { posKey } from '../utils/gridGeometry';

/*
 * UI パーツ（toggle / pulse / push ボタン、セルライト）の操作。
 * UI パーツは回路の本体の components に、core の ComponentJson のまま入れる。generator / tester はそのまま残す
 */

/** UI パーツの種類の一覧（ツールバーの選択肢の順） */
export const UI_PART_KINDS = [
  'toggle_btn',
  'pulse_btn',
  'push_btn',
  'cell_light',
] as const satisfies readonly UiPartKind[];

/** 種類がボタンか */
export function isButtonKind(kind: UiPartKind): kind is ButtonKind {
  return kind !== 'cell_light';
}

/** 文字列が UI パーツの種類か（Select の値を絞るため） */
export function isUiPartKind(value: string): value is UiPartKind {
  return (UI_PART_KINDS as readonly string[]).includes(value);
}

function isUiPartJson(c: ComponentJson): c is UiPartJson {
  return isUiPartKind(c.type);
}

/** 入力コンポーネント（値を外から決める）の type */
const INPUT_COMPONENT_TYPES: ReadonlySet<ComponentJson['type']> = new Set([
  'generator',
  'toggle_btn',
  'pulse_btn',
  'push_btn',
]);

/** 配置操作の結果 */
export type PlaceUiPartResult =
  | { success: true; circuitInput: CircuitJson }
  | { success: false; error: string };

/** 回路の UI パーツの一覧（描画用） */
export function toUiParts(circuitInput: CircuitJson): UiPart[] {
  return (circuitInput.components ?? []).filter(isUiPartJson).map((c) => ({
    kind: c.type,
    pos: { x: c.target[0], y: c.target[1] },
  }));
}

/** 入力コンポーネント（generator・ボタン）の target のキー（posKey）の集合 */
export function inputTargetKeys(circuitInput: CircuitJson): Set<string> {
  const keys = new Set<string>();
  for (const c of circuitInput.components ?? []) {
    if (INPUT_COMPONENT_TYPES.has(c.type)) {
      keys.add(posKey(c.target[0], c.target[1]));
    }
  }
  return keys;
}

/** ルートのセルを指すコンポーネント（generator・tester・UI パーツ）の target のキーの集合。instance 付きの tester は除く */
export function componentTargetKeys(circuitInput: CircuitJson): Set<string> {
  const keys = new Set<string>();
  for (const c of circuitInput.components ?? []) {
    if (c.type === 'tester' && c.instance) continue;
    keys.add(posKey(c.target[0], c.target[1]));
  }
  return keys;
}

function isAt(c: ComponentJson, pos: Pos): boolean {
  return c.target[0] === pos.x && c.target[1] === pos.y;
}

function withComponents(
  circuitInput: CircuitJson,
  components: ComponentJson[]
): CircuitJson {
  return { ...circuitInput, components };
}

/**
 * ボタンを pos に置けない理由（core の制約と同じ）。置けるなら null。
 * generator の target・入力ワイヤのあるセル・モジュールの出力ポートには置けない
 */
function buttonCellError(circuitInput: CircuitJson, pos: Pos): string | null {
  const components = circuitInput.components ?? [];
  if (components.some((c) => c.type === 'generator' && isAt(c, pos))) {
    return 'このセルにはジェネレータがあります';
  }
  if (circuitInput.wires.some((w) => w.d[0] === pos.x && w.d[1] === pos.y)) {
    return 'ボタンのセルにはワイヤを入力できません';
  }
  const outputPorts = new Set(
    (circuitInput.modules ?? []).flatMap((m) =>
      m.out.map(([x, y]) => posKey(x, y))
    )
  );
  if (outputPorts.has(posKey(pos.x, pos.y))) {
    return 'モジュールの出力ポートにはボタンを置けません';
  }
  return null;
}

/**
 * pos に kind の UI パーツを置く。検証に失敗したら理由を返す。
 * - 同じ種類があれば取り除く（配置モードのまま置く・外すを切り替える）
 * - ボタンを置くとき、別の種類のボタンがあれば種類を置き換える（components の中の位置は保つ）
 * - ボタンは generator の target・入力ワイヤのあるセル・モジュールの出力ポートに置けない（core の制約と同じ）
 * - ライトには制約がない（出力の重複は種類ごとに判定される）
 */
export function placeUiPart(
  circuitInput: CircuitJson,
  kind: UiPartKind,
  pos: Pos
): PlaceUiPartResult {
  const components = circuitInput.components ?? [];

  const sameIndex = components.findIndex(
    (c) => c.type === kind && isAt(c, pos)
  );
  if (sameIndex >= 0) {
    return {
      success: true,
      circuitInput: withComponents(
        circuitInput,
        components.filter((_, i) => i !== sameIndex)
      ),
    };
  }

  if (isButtonKind(kind)) {
    const otherButton = components.findIndex(
      (c) => isUiPartJson(c) && isButtonKind(c.type) && isAt(c, pos)
    );
    if (otherButton >= 0) {
      return {
        success: true,
        circuitInput: withComponents(
          circuitInput,
          components.map((c, i) =>
            i === otherButton ? { type: kind, target: [pos.x, pos.y] } : c
          )
        ),
      };
    }
    const error = buttonCellError(circuitInput, pos);
    if (error !== null) return { success: false, error };
  }

  // ライト・ボタンとも instance は書かない（書くと core がコード json で拒否する）
  const part: UiPartJson = { type: kind, target: [pos.x, pos.y] };
  return {
    success: true,
    circuitInput: withComponents(circuitInput, [...components, part]),
  };
}

/** cells のどれかを target とする UI パーツを取り除く。generator / tester は残す。取り除くものがなければ null */
export function removeUiPartsAt(
  circuitInput: CircuitJson,
  cells: Pos[]
): CircuitJson | null {
  const components = circuitInput.components ?? [];
  const keys = new Set(cells.map((c) => posKey(c.x, c.y)));
  const filtered = components.filter(
    (c) => !(isUiPartJson(c) && keys.has(posKey(c.target[0], c.target[1])))
  );
  if (filtered.length === components.length) return null;
  return withComponents(circuitInput, filtered);
}

/**
 * from にある kind の UI パーツを to に動かす（ドラッグ）。検証に失敗したら理由を返す。
 * - 配置（placeUiPart）と違い、移動先にあるパーツを外したり置き換えたりしない（同じ種類・別のボタンがあれば拒否する）
 * - ボタンの移動先の制約は配置と同じ
 * - components の中の位置は保つ
 */
export function moveUiPart(
  circuitInput: CircuitJson,
  kind: UiPartKind,
  from: Pos,
  to: Pos
): PlaceUiPartResult {
  const components = circuitInput.components ?? [];
  const index = components.findIndex((c) => c.type === kind && isAt(c, from));
  if (index < 0) {
    return { success: false, error: '動かす UI パーツが見つかりません' };
  }
  if (from.x === to.x && from.y === to.y) {
    return { success: true, circuitInput };
  }
  if (components.some((c) => c.type === kind && isAt(c, to))) {
    return {
      success: false,
      error: '移動先に同じ種類の UI パーツがあります',
    };
  }
  if (isButtonKind(kind)) {
    if (
      components.some(
        (c) => isUiPartJson(c) && isButtonKind(c.type) && isAt(c, to)
      )
    ) {
      return { success: false, error: '移動先には別のボタンがあります' };
    }
    const error = buttonCellError(circuitInput, to);
    if (error !== null) return { success: false, error };
  }
  return {
    success: true,
    circuitInput: withComponents(
      circuitInput,
      components.map((c, i) =>
        i === index ? { type: kind, target: [to.x, to.y] } : c
      )
    ),
  };
}
