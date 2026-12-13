import React, { useEffect, useRef, useState } from 'react';
import { useAtom } from 'jotai';
import type {
  ButtonStateMap,
  Circuit,
  CellStateMap,
  CircuitProblem,
  PanelId,
  Pos,
  SelectionRect,
} from '../types/circuit';
import { useGridZoom } from '../hooks/useGridZoom';
import { focusRequestAtom, viewportOffsetAtom } from '../stores/viewportAtom';
import { usePaneAtoms } from '../hooks/PaneAtomsContext';
import type { ModuleHandlers } from '../hooks/useGridInteraction';
import { cellCenter, getVisibleGridRange } from '../utils/gridGeometry';
import { cx } from '../../lib/class-names';
import styles from './GridView.module.scss';
import { GridCells } from './GridCells';
import { GridWires } from './GridWires';
import { GridModules } from './GridModules';
import { GridSubPorts } from './GridSubPorts';
import { GridParts } from './GridParts';
import { GridBand } from './GridBand';
import { GridProblems } from './GridProblems';
import { GridModuleGhost, type GridModuleGhostProps } from './GridModuleGhost';

export interface GridViewProps {
  circuit: Circuit;
  cellStates: CellStateMap;
  selectedCells: Pos[];
  handleCellClick: (pos: Pos, cellExists: boolean) => void;
  cellSize: number;
  selectionRect?: SelectionRect | null;
  isDragging: boolean;
  containerHandlers: {
    onMouseDown: (event: React.MouseEvent<HTMLElement>) => void;
    onKeyDown?: (event: React.KeyboardEvent<HTMLElement>) => void;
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
  /** 選択中のモジュールの添字 */
  selectedModuleIndex?: number | null;
  /** ドラッグ中のモジュールの添字 */
  draggingModuleIndex?: number | null;
  /** モジュールの当たり判定のイベント（null なら当たり判定なし） */
  moduleHandlers?: ModuleHandlers | null;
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
}

/** GridView — SVGで回路グリッドを描画するコンポーネント */
export function GridView({
  circuit,
  cellStates,
  selectedCells,
  handleCellClick,
  cellSize,
  selectionRect,
  isDragging,
  containerHandlers,
  svgHandlers,
  svgRef: externalSvgRef,
  onContextMenu,
  panelId,
  problems = [],
  ghost = null,
  selectedModuleIndex = null,
  draggingModuleIndex = null,
  moduleHandlers = null,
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
  useGridZoom(containerRef);
  const offsetAtom = paneAtoms?.viewportOffsetAtom ?? viewportOffsetAtom;
  const [offset, setOffset] = useAtom(offsetAtom);
  const [focusRequest, setFocusRequest] = useAtom(focusRequestAtom);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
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

  const cellSet = new Set(cells.map((c) => `${c.x},${c.y}`));
  const selectedSet = new Set(selectedCells.map((c) => `${c.x},${c.y}`));

  const { startGx, startGy, visibleCols, visibleRows } = getVisibleGridRange(
    offset,
    { width: viewWidth, height: viewHeight },
    cellSize
  );

  // viewBox内とその周辺のみ描画対象とする
  const allCoords: { x: number; y: number }[] = [];
  for (let gx = startGx; gx < startGx + visibleCols; gx++) {
    for (let gy = startGy; gy < startGy + visibleRows; gy++) {
      allCoords.push({ x: gx, y: gy });
    }
  }

  // 座標ラベル表示制御の閾値
  const showLabels = cellSize > 24;

  return (
    <div
      className={cx(styles.view, isDragging && styles.dragging)}
      ref={containerRef}
      // キー入力（Escape・矢印・Delete）を受けるため、フォーカスできるようにし、グリッドの mousedown でフォーカスする
      tabIndex={0}
      onMouseDown={(e) => {
        containerRef.current?.focus({ preventScroll: true });
        containerHandlers.onMouseDown(e);
      }}
      onKeyDown={containerHandlers.onKeyDown}
      onContextMenu={onContextMenu ?? ((e) => e.preventDefault())}
    >
      <svg
        ref={svgRef}
        className={styles.svg}
        width="100%"
        height="100%"
        viewBox={`${offset.x} ${offset.y} ${viewWidth} ${viewHeight}`}
        xmlns="http://www.w3.org/2000/svg"
        onClick={() => handleCellClick({ x: 0, y: 0 }, false)} // cellExists=false: セル外クリック、座標はダミー値
        onMouseDown={svgHandlers.onMouseDown}
        onMouseMove={svgHandlers.onMouseMove}
        onMouseUp={svgHandlers.onMouseUp}
        onMouseLeave={svgHandlers.onMouseLeave}
      >
        {/* セル */}
        <GridCells
          allCoords={allCoords}
          cellSet={cellSet}
          cellStates={cellStates}
          selectedSet={selectedSet}
          cellSize={cellSize}
          showLabels={showLabels}
          handleCellClick={handleCellClick}
        />

        {/* 帯の外の網掛け（定義の編集タブ） */}
        {circuit.subPorts && !readOnly && (
          <GridBand
            subPorts={circuit.subPorts}
            visible={{
              minX: startGx,
              maxX: startGx + visibleCols - 1,
              minY: startGy,
              maxY: startGy + visibleRows - 1,
            }}
            cellSize={cellSize}
          />
        )}

        {/* サブ回路ポート端子 */}
        {circuit.subPorts && (
          <GridSubPorts
            subPorts={circuit.subPorts}
            cellSize={cellSize}
            showLabels={showLabels}
          />
        )}

        {/* モジュール境界 */}
        <GridModules
          modules={modules}
          cellSize={cellSize}
          showLabels={showLabels}
          selectedIndex={selectedModuleIndex}
          draggingIndex={draggingModuleIndex}
          handlers={moduleHandlers}
        />

        {/* UI パーツ（モジュールの枠より前面、ワイヤより背面） */}
        <GridParts
          parts={circuit.parts}
          cellStates={cellStates}
          cellSize={cellSize}
          showLabels={showLabels}
          buttonStates={buttonStates}
          onButtonPress={onButtonPress}
          onButtonRelease={onButtonRelease}
        />

        {/* ワイヤ（矢印） */}
        <GridWires wires={wires} cellSize={cellSize} />

        {/* 配置・移動のプレビュー */}
        {ghost && (
          <GridModuleGhost
            {...ghost}
            cellSize={cellSize}
            showLabels={showLabels}
          />
        )}

        {/* 問題のセル */}
        {!readOnly && <GridProblems problems={problems} cellSize={cellSize} />}

        {/* 矩形選択オーバーレイ */}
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
      </svg>
      {notice && (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
