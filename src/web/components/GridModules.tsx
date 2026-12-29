import React from 'react';
import type { GridBounds, ModuleView, Pos } from '../types/circuit';
import type { ModuleHandlers } from '../hooks/useGridInteraction';
import { cx } from '../../lib/class-names';
import {
  MODULE_LABEL_BASELINE,
  MODULE_LABEL_CHAR_WIDTH,
  MODULE_LABEL_HEIGHT,
  MODULE_LABEL_PADDING_X,
  PORT_INDEX_BASELINE,
  PORT_INDEX_INSET_X,
  gridToSvg,
  inBounds,
} from '../utils/gridGeometry';
import styles from './GridModules.module.scss';

export interface GridModulesProps {
  modules: ModuleView[];
  cellSize: number;
  showLabels: boolean;
  selectedIndex?: number | null;
  /** ドラッグ中のモジュールの添字（元の箱を薄く描く） */
  draggingIndex?: number | null;
  /**
   * 枠線・ラベルのイベント。null なら当たり判定を持たない（Positive / Place などのモードでは、セルの操作を優先する）
   */
  handlers?: ModuleHandlers | null;
  /**
   * 表示範囲（マス）。この中のポートの番号だけを描く（範囲の外の <text> のレイアウトを省く）。省略したらすべて描く。
   * モジュールそのもの（枠・タブ・当たり判定）は間引かない
   */
  visible?: GridBounds;
}

/** モジュールのラベル。「ha0 : half_adder」、名前がなければ「（名前なし） : half_adder」 */
export function moduleLabel(mod: Pick<ModuleView, 'name' | 'def'>): string {
  return `${mod.name ?? '（名前なし）'} : ${mod.def}`;
}

/**
 * GridModules — モジュールの箱を描画するコンポーネント。
 * 箱の中には親回路のセルを置ける（仕様: 占有領域なし）ので、箱の内側ではなく、枠線とラベルのタブだけを当たり判定にする
 */
export const GridModules = React.memo(function GridModules({
  modules,
  cellSize,
  showLabels,
  selectedIndex = null,
  draggingIndex = null,
  handlers = null,
  visible,
}: GridModulesProps): React.ReactNode {
  const portVisible = (p: Pos) =>
    visible === undefined || inBounds(p.x, p.y, visible);
  return (
    <>
      {modules.map((mod) => {
        if (!mod.box) return null;
        const { minX, maxX, minY, maxY } = mod.box;
        const topLeft = gridToSvg(minX, minY, cellSize);
        const rectW = (maxX - minX + 1) * cellSize;
        const rectH = (maxY - minY + 1) * cellSize;
        const label = moduleLabel(mod);
        const selected = selectedIndex === mod.index;
        const tabW =
          label.length * MODULE_LABEL_CHAR_WIDTH + MODULE_LABEL_PADDING_X * 2;
        const interactive = handlers !== null;
        const hitProps = interactive
          ? {
              onMouseDown: (e: React.MouseEvent) =>
                handlers.onMouseDown(mod.index, e),
              onDoubleClick: (e: React.MouseEvent) =>
                handlers.onDoubleClick(mod.index, e),
              onContextMenu: (e: React.MouseEvent) =>
                handlers.onContextMenu(mod.index, e),
            }
          : {};
        return (
          <g
            key={`module-${mod.index}`}
            data-module-index={mod.index}
            role={interactive ? 'button' : undefined}
            aria-label={`モジュール ${mod.name ?? '（名前なし）'}（${mod.def}）`}
            aria-pressed={interactive ? selected : undefined}
            className={cx(
              styles.module,
              selected && styles.selected,
              draggingIndex === mod.index && styles.dragOrigin
            )}
            {...hitProps}
          >
            <rect
              x={topLeft.x}
              y={topLeft.y}
              width={rectW}
              height={rectH}
              className={styles.boundary}
              pointerEvents="none"
            />
            {showLabels &&
              mod.inputPorts.map((p, i) => {
                // key はポートの番号のまま（範囲に出入りしても、ほかのポートの要素を作り直さない）
                if (!portVisible(p)) return null;
                const cell = gridToSvg(p.x, p.y, cellSize);
                return (
                  <text
                    key={`in-${i}`}
                    x={cell.x + PORT_INDEX_INSET_X}
                    y={cell.y + PORT_INDEX_BASELINE}
                    className={styles.portIndex}
                    data-port-index={`in${i}`}
                  >
                    {i}
                  </text>
                );
              })}
            {showLabels &&
              mod.outputPorts.map((p, i) => {
                // key はポートの番号のまま（範囲に出入りしても、ほかのポートの要素を作り直さない）
                if (!portVisible(p)) return null;
                const cell = gridToSvg(p.x, p.y, cellSize);
                return (
                  <text
                    key={`out-${i}`}
                    x={cell.x + cellSize - PORT_INDEX_INSET_X}
                    y={cell.y + PORT_INDEX_BASELINE}
                    textAnchor="end"
                    className={styles.portIndex}
                    data-port-index={`out${i}`}
                  >
                    {i}
                  </text>
                );
              })}
            {/* ラベルのタブ（箱の上辺の外）。当たり判定を兼ねる */}
            <g
              className={styles.tab}
              pointerEvents={interactive ? 'all' : 'none'}
              data-module-label=""
            >
              <rect
                x={topLeft.x}
                y={topLeft.y - MODULE_LABEL_HEIGHT}
                width={tabW}
                height={MODULE_LABEL_HEIGHT}
                className={styles.tabBg}
              />
              {showLabels && (
                <text
                  x={topLeft.x + MODULE_LABEL_PADDING_X}
                  y={topLeft.y + MODULE_LABEL_BASELINE}
                  className={styles.tabText}
                >
                  {label}
                </text>
              )}
            </g>
            {/* 枠線の当たり判定（見た目の線より太い透明の線） */}
            {interactive && (
              <rect
                x={topLeft.x}
                y={topLeft.y}
                width={rectW}
                height={rectH}
                className={styles.hit}
                pointerEvents="stroke"
                data-module-hit=""
              />
            )}
          </g>
        );
      })}
    </>
  );
});
