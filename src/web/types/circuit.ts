import type {
  ClockIntervalJson,
  ComponentJson,
  WireKindJson,
} from 'lgcell2-core';
import type { Assert, Equal } from '../../lib/type-assert';
import type { ConsoleRef } from './console';

/** ワイヤの極性（'p' = positive、'n' = negative）。lgcell2-core の WireKindJson そのもの */
export type WireKind = WireKindJson;

/** コピー操作で保持するクリップボードデータ */
export interface ClipboardData {
  /** 正規化されたセル座標（左上が 0,0） */
  cells: Pos[];
  /** 正規化されたワイヤ（端点座標は cells に対応）。回路 JSON のワイヤと同じキー（s / d / k） */
  wires: { s: [number, number]; d: [number, number]; k: WireKind }[];
}

/** エディタのモード */
export type EditorMode =
  | 'view'
  | 'positive'
  | 'negative'
  | 'delete'
  | 'place-sub'
  | 'place-part'
  | 'place-input-port'
  | 'place-output-port';

/** グリッド座標 */
export interface Pos {
  x: number;
  y: number;
}

/** 矩形選択中のドラッグ状態（SVG ピクセル座標） */
export interface SelectionRect {
  /** ドラッグ開始点 */
  startX: number;
  startY: number;
  /** 現在のマウス位置 */
  currentX: number;
  currentY: number;
}

/** パース済みワイヤ */
export interface Wire {
  src: Pos;
  dst: Pos;
  kind: WireKind;
}

/** グリッドの範囲（セル単位のグリッド座標） */
export interface GridBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** 描画・当たり判定用のモジュール情報 */
export interface ModuleView {
  /** 本体の modules の添字（選択・削除の対象を指す） */
  index: number;
  def: string;
  /** インスタンス名。なければ null */
  name: string | null;
  inputPorts: Pos[];
  outputPorts: Pos[];
  /** 箱（moduleBox）。ポートが 1 つもないモジュールは null（描画しない） */
  box: GridBounds | null;
}

/** サブ回路のポート端子情報（描画用） */
export interface SubPorts {
  inputPorts: Pos[];
  outputPorts: Pos[];
}

/** コンポーネントの種類（core の ComponentJson の type）。定義の DefComponentJson はこの部分集合 */
export type ComponentKind = ComponentJson['type'];

/** UI パーツの JSON（core の ComponentJson のうち、webui が編集する 4 種類） */
export type UiPartJson = Extract<
  ComponentJson,
  { type: 'toggle_btn' | 'pulse_btn' | 'push_btn' | 'cell_light' }
>;

/** UI パーツの種類。JSON の type と同じ文字列 */
export type UiPartKind = UiPartJson['type'];

/**
 * UiPartKind が 4 つの文字列とちょうど一致することの型検査。
 * Extract は core が type の文字列を変えるとエラーにならずに狭い型になるため、ここで気付けるようにする
 */
export type UiPartKindCheck = Assert<
  Equal<UiPartKind, 'toggle_btn' | 'pulse_btn' | 'push_btn' | 'cell_light'>
>;

/** ボタンの種類 */
export type ButtonKind = Exclude<UiPartKind, 'cell_light'>;

/** 描画用の UI パーツ */
export interface UiPart {
  kind: UiPartKind;
  pos: Pos;
}

/** 目印として描くコンポーネントの種類（UI パーツ以外） */
export type MarkerKind = Exclude<ComponentKind, UiPartKind>;

/**
 * MarkerKind が 5 つの文字列とちょうど一致することの型検査（UiPartKindCheck と同じ理由）。
 * core が種類を足すとここで気付く
 */
export type MarkerKindCheck = Assert<
  Equal<
    MarkerKind,
    'generator' | 'tester' | 'rand_in' | 'clock' | 'cell_color3_light'
  >
>;

/**
 * 描画用の目印（UI パーツ以外のコンポーネント）。種類ごとに表示に使う値を持つ。
 * UI パーツ（UiPart）と違い操作を持たないので、型を分ける
 */
export type ComponentMarker =
  | { kind: 'generator'; pos: Pos; pattern: string; loop: boolean }
  /** instance はインスタンスタブに描くときだけ持つ（<title> に出す） */
  | {
      kind: 'tester';
      pos: Pos;
      expected: string;
      loop: boolean;
      instance?: string;
    }
  | { kind: 'rand_in'; pos: Pos }
  | { kind: 'clock'; pos: Pos; interval: ClockIntervalJson }
  /** pos は左上（R の端子） */
  | { kind: 'cell_color3_light'; pos: Pos };

/** パース済み回路データ（描画用） */
export interface Circuit {
  cells: Pos[];
  wires: Wire[];
  bounds: GridBounds;
  modules: ModuleView[];
  /** UI パーツ（回路の本体の components のうち、ボタン・ライト） */
  parts: UiPart[];
  /** 目印（回路の本体の components のうち、UI パーツ以外） */
  markers: ComponentMarker[];
  subPorts?: SubPorts;
}

/** セル座標をキーとした状態マップ。キーは "x,y" 形式の文字列 */
export type CellStateMap = Map<string, boolean>;

/** シミュレータが持つボタンの状態。値は現在の値（次の tick で書き込まれる値）。キーは用途ごとに決める（下記） */
export type ButtonStateMap = Map<string, { kind: ButtonKind; value: boolean }>;

/** 操作するボタン。instance は空文字列（ルート）またはインスタンスパス（'/' 区切り） */
export interface ButtonRef {
  instance: string;
  pos: Pos;
}

/**
 * シミュレータのボタンを識別するキー。`${instance}|${x},${y}`（instance に '|' は現れない前提をここに閉じ込める）。
 * useSimulation の buttonStates はこのキーで持つ（グリッドに渡すときはルートのボタンだけを posKey にする）
 */
export function buttonKey(instance: string, x: number, y: number): string {
  return `${instance}|${x},${y}`;
}

/** buttonKey で持つボタンの状態から、ルートのボタンだけを posKey（"x,y"）のキーで取り出す（グリッド用） */
export function rootButtonStatesOf(states: ButtonStateMap): ButtonStateMap {
  const root: ButtonStateMap = new Map();
  for (const [key, state] of states) {
    // ルートの buttonKey は '|x,y'。'|' の後ろが posKey と同じ形
    if (key.startsWith('|')) root.set(key.slice(1), state);
  }
  return root;
}

/** シミュレーションの実行状態 */
export type SimulationStatus = 'stopped' | 'running' | 'paused';

/** パネル識別子 */
export type PanelId = string;

/** Main 回路を指す参照 */
export interface MainCircuitRef {
  main: true;
}

/** サブ回路を指す参照 */
export interface SubCircuitRef {
  main: false;
  id: string;
}

/** 回路への参照。Main かサブ回路かを構造で識別する */
export type CircuitRef = MainCircuitRef | SubCircuitRef;

/** Main 回路の参照定数 */
export const MAIN_CIRCUIT_REF: MainCircuitRef = { main: true };

/** CircuitRef の表示名を返す */
export function circuitRefDisplayName(ref: CircuitRef): string {
  return ref.main ? 'Main' : ref.id;
}

/** 2 つの CircuitRef が同じ回路を指すか */
export function circuitRefEquals(a: CircuitRef, b: CircuitRef): boolean {
  return a.main ? b.main : !b.main && a.id === b.id;
}

/** 回路（グリッド）を表示するパネルの状態（回路参照 + ビュー状態） */
export interface CircuitPanelState {
  kind: 'circuit';
  id: PanelId;
  circuitRef: CircuitRef;
  /**
   * インスタンスタブなら、ルートからのインスタンス名の列（例: ['adder0', 'ha1']）。
   * circuitRef は最後のインスタンスの定義を指す。編集タブなら null（省略も null と同じ）
   */
  instancePath?: string[] | null;
  /** SVG viewBox のオフセット（SVG ピクセル座標） */
  viewportOffset: Pos;
  /** 1 セルあたりの描画サイズ（px） */
  cellSize: number;
}

/** コンソールタブのモード。レイアウトの編集と、シミュレーション中の操作 */
export type ConsoleMode = 'edit' | 'operate';

/** コンソールを表示するパネルの状態 */
export interface ConsolePanelState {
  kind: 'console';
  id: PanelId;
  consoleRef: ConsoleRef;
  mode: ConsoleMode;
}

/**
 * パネル（タブ）の状態。回路のパネルとコンソールのパネルの判別共用体。
 * kind は必須（省略を回路とみなさない。型で漏れに気付けるようにする）
 */
export type PanelState = CircuitPanelState | ConsolePanelState;

/** 回路（グリッド）のパネルか */
export function isCircuitPanel(p: PanelState): p is CircuitPanelState {
  return p.kind === 'circuit';
}

/** コンソールのパネルか */
export function isConsolePanel(p: PanelState): p is ConsolePanelState {
  return p.kind === 'console';
}

/** 回路の問題 1 件。どの回路の、どのセルか */
export interface CircuitProblem {
  circuit: CircuitRef;
  /** core のコード。webui 独自のものは `webui-` で始める */
  code: string;
  /** 表示用の日本語メッセージ */
  message: string;
  /** circuit のローカル座標。セルを特定できなければ null */
  pos: Pos | null;
}
