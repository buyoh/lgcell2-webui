/** ワイヤの極性。lgcell2-core の WireKindJson と同じ値の union 型。 */
export type WireKind = 'positive' | 'negative';

/** コピー操作で保持するクリップボードデータ */
export interface ClipboardData {
  /** 正規化されたセル座標（左上が 0,0） */
  cells: Pos[];
  /** 正規化されたワイヤ（端点座標は cells に対応） */
  wires: { src: [number, number]; dst: [number, number]; kind: WireKind }[];
}

/** エディタのモード */
export type EditorMode =
  | 'view'
  | 'positive'
  | 'negative'
  | 'delete'
  | 'place-sub'
  | 'place-input-port'
  | 'place-output-port';

/** グリッド座標 */
export interface Pos {
  x: number;
  y: number;
}

/** 矩形選択中のドラッグ状態（SVG ピクセル座標） */
export interface SelectionRect {
  /** SVG 座標系でのドラッグ開始点（px） */
  startX: number;
  startY: number;
  /** SVG 座標系での現在のマウス位置（px） */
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

/** パース済み回路データ（描画用） */
export interface Circuit {
  cells: Pos[];
  wires: Wire[];
  bounds: GridBounds;
  modules: ModuleView[];
  subPorts?: SubPorts;
}

/** セル座標をキーとした状態マップ。キーは "x,y" 形式の文字列 */
export type CellStateMap = Map<string, boolean>;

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
  if (a.main && b.main) return true;
  if (!a.main && !b.main) return a.id === b.id;
  return false;
}

/** パネルの全状態（回路参照 + ビュー状態） */
export interface PanelState {
  id: PanelId;
  circuitRef: CircuitRef;
  /** SVG viewBox のオフセット（SVG ピクセル座標） */
  viewportOffset: Pos;
  /** 1 セルあたりの描画サイズ（px） */
  cellSize: number;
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
