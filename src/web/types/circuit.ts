/** ワイヤの極性。WasmWireKind と同じ値の union 型。 */
export type WireKind = 'positive' | 'negative';

/** エディタのモード */
export type EditorMode = 'view' | 'positive' | 'negative' | 'delete';

/** グリッド座標 */
export interface Pos {
  x: number;
  y: number;
}

/** パース済みワイヤ */
export interface Wire {
  src: Pos;
  dst: Pos;
  kind: WireKind;
}

/** グリッドの範囲 */
export interface GridBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** パース済み回路データ（描画用） */
export interface Circuit {
  cells: Pos[];
  wires: Wire[];
  bounds: GridBounds;
}

/** セル座標をキーとした状態マップ。キーは "x,y" 形式の文字列 */
export type CellStateMap = Map<string, boolean>;

/** シミュレーションの実行状態 */
export type SimulationStatus = 'stopped' | 'running' | 'paused';

/** パネル識別子 */
export type PanelId = string;

/** パネルの全状態（回路データ + ビュー状態） */
export interface PanelState {
  id: PanelId;
  title: string;
  circuitInput: import('../libs/lgcell2-core/lgcell2_core').WasmCircuitInput;
  viewportOffset: Pos;
  cellSize: number;
}

/** 画面分割の方向 */
export type SplitDirection = 'horizontal' | 'vertical';

/** 分割ノード */
export interface SplitNode {
  type: 'split';
  direction: SplitDirection;
  ratio: number;
  first: LayoutNode;
  second: LayoutNode;
}

/** ペインノード（末端） */
export interface PaneNode {
  type: 'pane';
  panelId: PanelId;
}

/** レイアウトツリーのノード */
export type LayoutNode = SplitNode | PaneNode;
