import type { CircuitJson, ComponentJson } from 'lgcell2-core';
import type {
  ButtonKind,
  ComponentKind,
  ComponentMarker,
  Pos,
  UiPart,
  UiPartJson,
  UiPartKind,
} from '../types/circuit';
import { color3BlankCell, color3TerminalCells } from '../utils/color3-light';
import { posKey } from '../utils/gridGeometry';
import { COMPONENT_NAME_JA } from './component-names';

/*
 * コンポーネント（core の ComponentJson）を扱う純粋な関数。
 * UI パーツ（toggle / pulse / push ボタン、セルライト）の配置・移動のほか、全種類のコンポーネントが作るセル・
 * 占めるマス・削除をここに置く（ファイル名は UI パーツのまま）。
 * UI パーツは回路の本体の components に、core の ComponentJson のまま入れる
 */

/** UI パーツの種類の一覧（ツールバーの選択肢の順） */
export const UI_PART_KINDS = [
  'toggle_btn',
  'pulse_btn',
  'push_btn',
  'cell_light',
] as const satisfies readonly UiPartKind[];

/** 種類がボタンか（UI パーツ以外の種類も受け取る） */
export function isButtonKind(kind: ComponentKind): kind is ButtonKind {
  return kind === 'toggle_btn' || kind === 'pulse_btn' || kind === 'push_btn';
}

/** 文字列が UI パーツの種類か（Select の値を絞るため） */
export function isUiPartKind(value: string): value is UiPartKind {
  return (UI_PART_KINDS as readonly string[]).includes(value);
}

function isUiPartJson(c: ComponentJson): c is UiPartJson {
  return isUiPartKind(c.type);
}

/**
 * 入力コンポーネント（値を外から決める）の type。core の「入出力コンポーネント」の規則と同じ集合。
 * ワイヤの追加・モジュールの配置・ボタンの配置の判定が共有する。
 *
 * バグ修正: 旧実装は generator とボタンだけを入れていた。core は rand_in / clock も入力コンポーネントとして扱う
 * （input-target-has-incoming-wires / duplicate-input-target / module-output-is-input-target）ので、
 * 読み込んだ回路の rand_in / clock の target にワイヤを引けたり、ボタン・モジュールの出力ポートを置けたりした。
 * rand_in / clock を足し、判定をこの 1 か所の集合にそろえる
 */
const INPUT_COMPONENT_TYPES: ReadonlySet<ComponentKind> =
  new Set<ComponentKind>([
    'generator',
    'toggle_btn',
    'pulse_btn',
    'push_btn',
    'rand_in',
    'clock',
  ]);

/**
 * コンポーネントが、置かれた本体に作るセル（core の circuit-json.md の「セル」の規則を写す）。
 * - cell_color3_light は R・G・B の 3 端子（右下はセルにならない）
 * - instance を指定した tester はルートのセルを作らない（target はインスタンスのローカル座標）。
 *   instance が空文字列ならルート扱い（core の仕様）
 * - ほかは target の 1 セル
 *
 * バグ修正: 旧実装（componentTargetKeys）はどの種類も target の 1 セルだけを足していた。
 * core は cell_color3_light の 3 端子をセルとして作るので、G・B の端子がグリッドに描かれず、
 * インスタンスタブで値も読まれなかった（グリッドと core のセルの集合がずれる）。
 * 種類ごとのセルをここで求め、描画・貼り付けの判定・値の読み出し・削除が共有する
 */
export function componentCells(c: ComponentJson): [number, number][] {
  const [x, y] = c.target;
  switch (c.type) {
    case 'cell_color3_light':
      return color3TerminalCells(x, y);
    case 'tester':
      return c.instance ? [] : [[x, y]];
    default:
      return [[x, y]];
  }
}

/** 本体のコンポーネントが作るセル（componentCells）のキー（posKey）の集合 */
export function componentCellKeys(circuitInput: CircuitJson): Set<string> {
  const keys = new Set<string>();
  for (const c of circuitInput.components ?? []) {
    for (const [x, y] of componentCells(c)) keys.add(posKey(x, y));
  }
  return keys;
}

/** 本体の cell_color3_light の右下のマス（セルを置けない）のキーの集合 */
export function color3BlankKeys(circuitInput: CircuitJson): Set<string> {
  const keys = new Set<string>();
  for (const c of circuitInput.components ?? []) {
    if (c.type !== 'cell_color3_light') continue;
    const [x, y] = color3BlankCell(c.target[0], c.target[1]);
    keys.add(posKey(x, y));
  }
  return keys;
}

/** 本体の cell_color3_light の占有マス（3 端子と右下の 4 マス）のキーの集合 */
export function color3FootprintKeys(circuitInput: CircuitJson): Set<string> {
  const keys = new Set<string>();
  for (const c of circuitInput.components ?? []) {
    if (c.type !== 'cell_color3_light') continue;
    const [x, y] = c.target;
    for (const [cx, cy] of [
      ...color3TerminalCells(x, y),
      color3BlankCell(x, y),
    ]) {
      keys.add(posKey(cx, cy));
    }
  }
  return keys;
}

/** cell_color3_light の右下のマスにセルを置こうとしたときの文言 */
export const COLOR3_BLANK_ERROR =
  'カラーライトの右下のマスにはセルを置けません';

/** cell_color3_light の占有マスに cell_light を置こうとしたときの文言 */
const COLOR3_FOOTPRINT_ERROR = 'カラーライトと重なる位置にはライトを置けません';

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

/** コンポーネントを目印にする。UI パーツは null（GridParts が描く） */
function toMarker(c: ComponentJson): ComponentMarker | null {
  const pos = { x: c.target[0], y: c.target[1] };
  switch (c.type) {
    case 'generator':
      return { kind: c.type, pos, pattern: c.pattern, loop: c.loop ?? false };
    case 'tester':
      return {
        kind: c.type,
        pos,
        expected: c.expected,
        loop: c.loop ?? false,
      };
    case 'rand_in':
    case 'cell_color3_light':
      return { kind: c.type, pos };
    case 'clock':
      return { kind: c.type, pos, interval: c.interval };
    default:
      return null;
  }
}

/**
 * 回路の本体の目印の一覧（描画用）。instance を指定した tester は入れない（ルートのセルを作らない）。
 *
 * バグ修正: 旧実装は UI パーツ 4 種類しか描かず、読み込んだ generator / tester / rand_in / clock / cell_color3_light は
 * セルだけが描かれて正体が見えなかった。UI パーツ以外を目印として描くために取り出す
 */
export function toComponentMarkers(
  circuitInput: CircuitJson
): ComponentMarker[] {
  return (circuitInput.components ?? []).flatMap((c) => {
    if (c.type === 'tester' && c.instance) return [];
    const marker = toMarker(c);
    return marker ? [marker] : [];
  });
}

/**
 * インスタンスタブに描く、ルートの tester のうち instance が path（'/' でつなぐ）と一致するもの。
 * target はそのインスタンスの定義のローカル座標なので、インスタンスタブの座標にそのまま描ける。
 * 目印の instance に tester の instance を入れる
 */
export function instanceTesterMarkers(
  project: CircuitJson,
  path: string[]
): ComponentMarker[] {
  const pathString = path.join('/');
  return (project.components ?? []).flatMap((c): ComponentMarker[] =>
    c.type === 'tester' && c.instance && c.instance === pathString
      ? [
          {
            kind: 'tester',
            pos: { x: c.target[0], y: c.target[1] },
            expected: c.expected,
            loop: c.loop ?? false,
            instance: c.instance,
          },
        ]
      : []
  );
}

/** 入力コンポーネント（generator・ボタン・rand_in・clock）の target のキー（posKey）の集合 */
export function inputTargetKeys(circuitInput: CircuitJson): Set<string> {
  const keys = new Set<string>();
  for (const c of circuitInput.components ?? []) {
    if (INPUT_COMPONENT_TYPES.has(c.type)) {
      keys.add(posKey(c.target[0], c.target[1]));
    }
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
 * ボタン以外の入力コンポーネント（generator・rand_in・clock）の target・cell_color3_light の右下のマス・
 * 入力ワイヤのあるセル・モジュールの出力ポートには置けない。ボタンどうしは呼び出し元が置き換え・拒否を決める。
 *
 * バグ修正: 旧実装は generator の target しか確かめず、rand_in / clock の target（core の duplicate-input-target）と
 * cell_color3_light の右下のマス（color-light-blank-occupied）にボタンを置けた。
 * 入力コンポーネントの集合（INPUT_COMPONENT_TYPES）と右下のマス（color3BlankKeys）で判定する
 */
function buttonCellError(circuitInput: CircuitJson, pos: Pos): string | null {
  const components = circuitInput.components ?? [];
  const blocker = components.find(
    (c) =>
      INPUT_COMPONENT_TYPES.has(c.type) && !isButtonKind(c.type) && isAt(c, pos)
  );
  if (blocker)
    return `このセルには${COMPONENT_NAME_JA[blocker.type]}があります`;
  if (color3BlankKeys(circuitInput).has(posKey(pos.x, pos.y))) {
    return COLOR3_BLANK_ERROR;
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
 * cell_light を pos に置けない理由。置けるなら null。
 * cell_color3_light の占有マス（3 端子と右下）には置けない（core の display-footprint-overlap / color-light-blank-occupied）。
 *
 * バグ修正: 旧実装はライトに制約を設けず、読み込んだ cell_color3_light の占有マスに cell_light を置け、
 * core が回路を拒否した。color3FootprintKeys で判定する
 */
function lightCellError(circuitInput: CircuitJson, pos: Pos): string | null {
  return color3FootprintKeys(circuitInput).has(posKey(pos.x, pos.y))
    ? COLOR3_FOOTPRINT_ERROR
    : null;
}

/** kind の UI パーツを pos に置けない理由（ボタン・ライトの制約）。置けるなら null */
function partCellError(
  circuitInput: CircuitJson,
  kind: UiPartKind,
  pos: Pos
): string | null {
  return isButtonKind(kind)
    ? buttonCellError(circuitInput, pos)
    : lightCellError(circuitInput, pos);
}

/**
 * pos に kind の UI パーツを置く。検証に失敗したら理由を返す。
 * - 同じ種類があれば取り除く（配置モードのまま置く・外すを切り替える）
 * - ボタンを置くとき、別の種類のボタンがあれば種類を置き換える（components の中の位置は保つ）
 * - ボタンは入力コンポーネント（generator・rand_in・clock）の target・cell_color3_light の右下のマス・
 *   入力ワイヤのあるセル・モジュールの出力ポートに置けない（core の制約と同じ）
 * - ライトは cell_color3_light の占有マスに置けない。ほかの制約はない（出力の重複は種類ごとに判定される）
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
  }
  const error = partCellError(circuitInput, kind, pos);
  if (error !== null) return { success: false, error };

  // ライト・ボタンとも instance は書かない（書くと core がコード json で拒否する）
  const part: UiPartJson = { type: kind, target: [pos.x, pos.y] };
  return {
    success: true,
    circuitInput: withComponents(circuitInput, [...components, part]),
  };
}

/** 削除で選べるマス。cell_color3_light は占有マス（3 端子と右下）、ほかは作るセル（componentCells） */
function removableCells(c: ComponentJson): [number, number][] {
  if (c.type !== 'cell_color3_light') return componentCells(c);
  const [x, y] = c.target;
  return [...color3TerminalCells(x, y), color3BlankCell(x, y)];
}

/**
 * cells のどれかを、作るセル（componentCells）に含むコンポーネントを取り除く。取り除くものがなければ null。
 * - cell_color3_light は R・G・B の端子と右下のマスのどれを選んでも取り除く
 *   （右下のマスはセルではないが、View モードではどのマスも選べるので、選んで Delete して何も起きないことを避ける）
 * - instance を指定した tester はルートのセルを作らないので取り除かれない
 *
 * バグ修正: 旧実装（removeUiPartsAt）は 4 種類の UI パーツだけを取り除いた。generator などの target は
 * セルとして描かれる（existingCellKeys）のに、選んで Delete してもコンポーネントが残り、セルを消せなかった。
 * 全種類を、描くセルと同じ規則（componentCells）で取り除く
 */
export function removeComponentsAt(
  circuitInput: CircuitJson,
  cells: Pos[]
): CircuitJson | null {
  const components = circuitInput.components ?? [];
  const keys = new Set(cells.map((c) => posKey(c.x, c.y)));
  const filtered = components.filter(
    (c) => !removableCells(c).some(([x, y]) => keys.has(posKey(x, y)))
  );
  if (filtered.length === components.length) return null;
  return withComponents(circuitInput, filtered);
}

/**
 * from にある kind の UI パーツを to に動かす（ドラッグ）。検証に失敗したら理由を返す。
 * - 配置（placeUiPart）と違い、移動先にあるパーツを外したり置き換えたりしない（同じ種類・別のボタンがあれば拒否する）
 * - ボタン・ライトの移動先の制約は配置と同じ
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
  }
  const error = partCellError(circuitInput, kind, to);
  if (error !== null) return { success: false, error };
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
