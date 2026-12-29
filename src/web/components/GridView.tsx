import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAtom } from 'jotai';
import type {
  ButtonStateMap,
  Circuit,
  CellStateMap,
  CircuitProblem,
  GridBounds,
  PanelId,
  Pos,
  SelectionRect,
} from '../types/circuit';
import { useGridWheel } from '../hooks/useGridWheel';
import type { Keymap } from '../utils/keymap';
import { focusRequestAtom, viewportOffsetAtom } from '../stores/viewportAtom';
import { usePaneAtoms } from '../hooks/PaneAtomsContext';
import type {
  ModuleHandlers,
  PartDrag,
  PartHandlers,
} from '../hooks/useGridInteraction';
import { cellCenter, getVisibleGridRange } from '../utils/gridGeometry';
import { cx } from '../../lib/class-names';
import styles from './GridView.module.scss';
import { GridSurface } from './GridSurface';
import { GridActiveCells } from './GridActiveCells';
import { GridCellLabels } from './GridCellLabels';
import { GridCellHitArea } from './GridCellHitArea';
import { GridSelection } from './GridSelection';
import { GridWires } from './GridWires';
import { GridModules } from './GridModules';
import { GridSubPorts } from './GridSubPorts';
import { GridParts } from './GridParts';
import { GridMarkers } from './GridMarkers';
import { markerDescriptions } from './marker-labels';
import { GridBand } from './GridBand';
import { GridProblems } from './GridProblems';
import { GridModuleGhost, type GridModuleGhostProps } from './GridModuleGhost';
import { GridPasteGhost } from './GridPasteGhost';
import type { PastePlan } from '../services/circuitOperations';

export interface GridViewProps {
  circuit: Circuit;
  cellStates: CellStateMap;
  selectedCells: Pos[];
  /** マス（ワイヤの有無を問わない）のクリック */
  handleCellClick: (pos: Pos) => void;
  /** 背景のクリック（マスの当たり判定の外で <svg> に届いた click。座標を持たない） */
  handleBackgroundClick: () => void;
  /** 地（表示範囲を覆う当たり判定）のクリック。マスはポインタの座標から求める（useGridInteraction の handleSurfaceClick） */
  onSurfaceClick?: (event: React.MouseEvent) => void;
  cellSize: number;
  selectionRect?: SelectionRect | null;
  isDragging: boolean;
  containerHandlers: {
    onMouseDown: (event: React.MouseEvent<HTMLElement>) => void;
    onKeyDown?: (event: React.KeyboardEvent<HTMLElement>) => void;
    onKeyUp?: (event: React.KeyboardEvent<HTMLElement>) => void;
    onBlur?: () => void;
  };
  svgHandlers: {
    onMouseDown: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseMove: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseUp: (event: React.MouseEvent<SVGSVGElement>) => void;
    onMouseLeave?: (event: React.MouseEvent<SVGSVGElement>) => void;
  };
  svgRef?: React.RefObject<SVGSVGElement>;
  onContextMenu?: (event: React.MouseEvent) => void;
  /** 表示しているパネル。ビューポートを動かす要求（focusRequestAtom）の宛先の判定に使う */
  panelId?: PanelId;
  /** 表示中の回路の問題（pos のあるものをセルの枠で示す） */
  problems?: CircuitProblem[];
  selectedModuleIndex?: number | null;
  draggingModuleIndex?: number | null;
  /** モジュールの当たり判定のイベント（null なら当たり判定なし） */
  moduleHandlers?: ModuleHandlers | null;
  /** UI パーツの当たり判定のイベント（null ならドラッグで動かせない） */
  partHandlers?: PartHandlers | null;
  /** ドラッグ中の UI パーツと移動量 */
  partDrag?: PartDrag | null;
  /** シミュレータが持つボタンの値（ルートの回路だけ） */
  buttonStates?: ButtonStateMap;
  /** ボタンを押す・離す。View モードのときだけ渡す */
  onButtonPress?: (pos: Pos) => void;
  onButtonRelease?: (pos: Pos) => void;
  /** グリッドの上に出す通知（値を表示しない理由など） */
  notice?: string | null;
  /** 読み取り専用のタブ（インスタンスタブ）。帯の網掛けと問題の印を出さない（編集しない画面のため） */
  readOnly?: boolean;
  /** 配置・移動のプレビュー */
  ghost?: Omit<GridModuleGhostProps, 'cellSize' | 'showLabels'> | null;
  /** 浮かせた貼り付け（表示する位置で計算済み） */
  pasteGhost?: PastePlan | null;
  /**
   * 値が変わったら（null 以外）グリッドのコンテナにフォーカスする。
   * 浮かせた貼り付けを始めたとき、キー（Enter・Escape・矢印）がすぐ効くようにする
   */
  focusToken?: unknown;
  /** 入力と操作の対応（ホイールのズーム・パン）。省略時は標準のプリセット */
  keymap?: Keymap;
}

/** problems の既定値。層（GridProblems）の memo のため、毎回新しい配列を作らない */
const NO_PROBLEMS: CircuitProblem[] = [];

/** GridView — SVGで回路グリッドを描画するコンポーネント */
export function GridView({
  circuit,
  cellStates,
  selectedCells,
  handleCellClick,
  handleBackgroundClick,
  onSurfaceClick,
  cellSize,
  selectionRect,
  isDragging,
  containerHandlers,
  svgHandlers,
  svgRef: externalSvgRef,
  onContextMenu,
  panelId,
  problems = NO_PROBLEMS,
  ghost = null,
  pasteGhost = null,
  focusToken = null,
  keymap,
  selectedModuleIndex = null,
  draggingModuleIndex = null,
  moduleHandlers = null,
  partHandlers = null,
  partDrag = null,
  notice = null,
  readOnly = false,
  buttonStates,
  onButtonPress,
  onButtonRelease,
}: GridViewProps): React.ReactNode {
  const { cells, wires, modules } = circuit;

  const paneAtoms = usePaneAtoms();
  const containerRef = useRef<HTMLDivElement>(null);
  const internalSvgRef = useRef<SVGSVGElement>(null);
  const svgRef = externalSvgRef ?? internalSvgRef;
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  useGridWheel(containerRef, keymap);
  const offsetAtom = paneAtoms?.viewportOffsetAtom ?? viewportOffsetAtom;
  const [offset, setOffset] = useAtom(offsetAtom);
  const [focusRequest, setFocusRequest] = useAtom(focusRequestAtom);

  useEffect(() => {
    const el = containerRef.current!;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      setContainerSize({ width: rect.width, height: rect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const viewWidth = Math.max(containerSize.width, 1);
  const viewHeight = Math.max(containerSize.height, 1);

  // 自分のパネル宛ての要求があれば、pos が画面の中央に来るようにオフセットを設定し、要求を消す
  useEffect(() => {
    if (!focusRequest || focusRequest.panelId !== panelId) return;
    if (containerSize.width === 0 || containerSize.height === 0) return;
    const { cx: centerX, cy: centerY } = cellCenter(
      focusRequest.pos.x,
      focusRequest.pos.y,
      cellSize
    );
    setOffset({
      x: centerX - containerSize.width / 2,
      y: centerY - containerSize.height / 2,
    });
    setFocusRequest(null);
  }, [
    focusRequest,
    panelId,
    containerSize,
    cellSize,
    setOffset,
    setFocusRequest,
  ]);

  // Menu のフォーカス復帰に任せないのは、UI パーツのボタンの上で右クリックした場合
  // （ボタンの mousedown が伝播を止め、フォーカスが SVG の <g> に入る）に、Menu が戻し先にできず body に落ちるため
  useEffect(() => {
    if (focusToken === null) return;
    containerRef.current?.focus({ preventScroll: true });
  }, [focusToken]);

  const { startGx, startGy, visibleCols, visibleRows } = getVisibleGridRange(
    offset,
    { width: viewWidth, height: viewHeight },
    cellSize
  );
  // 表示範囲とその周辺（マス）。始点のマスが変わらない限り同じ参照にする（層の memo のため）
  const visible = useMemo<GridBounds>(
    () => ({
      minX: startGx,
      maxX: startGx + visibleCols - 1,
      minY: startGy,
      maxY: startGy + visibleRows - 1,
    }),
    [startGx, startGy, visibleCols, visibleRows]
  );

  const showLabels = cellSize > 24;
  // 目印の説明は、GridCellHitArea がそのマスに置く当たり判定に <title> として出す（目印はポインタのイベントを受けない）
  const markerTitles = useMemo(
    () => markerDescriptions(circuit.markers, cellStates),
    [circuit.markers, cellStates]
  );

  return (
    <div
      className={cx(styles.view, isDragging && styles.dragging)}
      ref={containerRef}
      // キー入力（Escape・矢印・Delete・Ctrl+C など）を受けるため、フォーカスできるようにし、グリッドの mousedown でフォーカスする
      tabIndex={0}
      onMouseDown={(e) => {
        containerRef.current!.focus({ preventScroll: true });
        containerHandlers.onMouseDown(e);
      }}
      onKeyDown={containerHandlers.onKeyDown}
      onKeyUp={containerHandlers.onKeyUp}
      onBlur={containerHandlers.onBlur}
      onContextMenu={onContextMenu ?? ((e) => e.preventDefault())}
    >
      <svg
        ref={svgRef}
        className={styles.svg}
        width="100%"
        height="100%"
        // viewBox は要素の大きさで固定し（1px = SVG の 1 単位）、パンは中身の <g> の transform で動かす。
        // viewBox が変わると、すべての <text> のレイアウトがやり直されるため（パンのたびに重い）。
        // 座標の変換（clientToSvgPoint）は <svg> と viewBox が 1:1 であることを前提にするので、
        // .svg に枠線・padding を付けない
        viewBox={`0 0 ${viewWidth} ${viewHeight}`}
        xmlns="http://www.w3.org/2000/svg"
        onClick={handleBackgroundClick}
        onMouseDown={svgHandlers.onMouseDown}
        onMouseMove={svgHandlers.onMouseMove}
        onMouseUp={svgHandlers.onMouseUp}
        onMouseLeave={svgHandlers.onMouseLeave}
      >
        <g
          data-grid-content=""
          transform={`translate(${-offset.x} ${-offset.y})`}
        >
          <GridSurface visible={visible} cellSize={cellSize} />
          <GridActiveCells
            cells={cells}
            cellStates={cellStates}
            visible={visible}
            cellSize={cellSize}
          />
          {showLabels && (
            <GridCellLabels visible={visible} cellSize={cellSize} />
          )}
          {/* 当たり判定は、アクティブなセルと座標ラベルより前面 */}
          <GridCellHitArea
            visible={visible}
            cellSize={cellSize}
            titles={markerTitles}
            onSurfaceClick={onSurfaceClick}
            onCellClick={handleCellClick}
          />

          {circuit.subPorts && !readOnly && (
            <GridBand
              subPorts={circuit.subPorts}
              visible={visible}
              cellSize={cellSize}
            />
          )}

          {circuit.subPorts && (
            <GridSubPorts
              subPorts={circuit.subPorts}
              cellSize={cellSize}
              showLabels={showLabels}
            />
          )}

          <GridModules
            modules={modules}
            // ポート番号を描くときだけ表示範囲で間引く。描かないとき（Size≤24）に渡すと、
            // 表示範囲の始点が変わるたびに memo した GridModules が無駄に再レンダーされる
            visible={showLabels ? visible : undefined}
            cellSize={cellSize}
            showLabels={showLabels}
            selectedIndex={selectedModuleIndex}
            draggingIndex={draggingModuleIndex}
            handlers={moduleHandlers}
          />

          {/* モジュールの枠より前面、ワイヤより背面 */}
          <GridParts
            parts={circuit.parts}
            cellStates={cellStates}
            cellSize={cellSize}
            showLabels={showLabels}
            buttonStates={buttonStates}
            onButtonPress={onButtonPress}
            onButtonRelease={onButtonRelease}
            onPartMouseDown={partHandlers?.onMouseDown}
            drag={partDrag}
          />

          {/* UI パーツより前面（ボタンの地に同じセルの目印が隠れないように）。目印は塗らないのでボタンを隠さない */}
          <GridMarkers
            markers={circuit.markers}
            cellStates={cellStates}
            cellSize={cellSize}
            showLabels={showLabels}
          />

          <GridWires wires={wires} cellSize={cellSize} />

          {!readOnly && (
            <GridProblems problems={problems} cellSize={cellSize} />
          )}

          {/* 選択中のセルの枠は、ワイヤ・部品・問題の枠より前面に描く。操作中のゴーストと矩形選択はさらに前面 */}
          <GridSelection selectedCells={selectedCells} cellSize={cellSize} />

          {ghost && (
            <GridModuleGhost
              {...ghost}
              cellSize={cellSize}
              showLabels={showLabels}
            />
          )}

          {pasteGhost && (
            <GridPasteGhost plan={pasteGhost} cellSize={cellSize} />
          )}

          {selectionRect && (
            <rect
              x={Math.min(selectionRect.startX, selectionRect.currentX)}
              y={Math.min(selectionRect.startY, selectionRect.currentY)}
              width={Math.abs(selectionRect.currentX - selectionRect.startX)}
              height={Math.abs(selectionRect.currentY - selectionRect.startY)}
              className={styles.selectionRect}
              pointerEvents="none"
            />
          )}
        </g>
      </svg>
      {notice && (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
