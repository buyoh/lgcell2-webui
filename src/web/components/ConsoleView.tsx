import React, { useEffect, useId, useState } from 'react';
import type { ConsoleJson } from 'lgcell2-core';
import type {
  ButtonRef,
  CellStateMap,
  Circuit,
  ConsoleMode,
} from '../types/circuit';
import type { ConsoleComponentDisplay } from '../services/console-display';
import { cx } from '../../lib/class-names';
import {
  CONSOLE_FALLBACK_SCALE,
  CONSOLE_HANDLE_PX,
  CONSOLE_HATCH_PX,
  RESIZE_HANDLES,
  isValidViewport,
  type ConsoleRect,
  type ResizeHandle,
} from '../utils/console-geometry';
import { describeComponent } from '../utils/console-kind-defs';
import { ConsoleComponentView } from './console-kind-views';
import styles from './ConsoleView.module.scss';

/** ハンドルの位置（矩形の幅・高さに対する比） */
const HANDLE_POSITION: Record<ResizeHandle, [number, number]> = {
  nw: [0, 0],
  n: [0.5, 0],
  ne: [1, 0],
  e: [1, 0.5],
  se: [1, 1],
  s: [0.5, 1],
  sw: [0, 1],
  w: [0, 0.5],
};

/** ハンドル → カーソルのクラス */
export const HANDLE_CURSOR_CLASS: Record<ResizeHandle, string | undefined> = {
  nw: styles.cursorNwse,
  se: styles.cursorNwse,
  ne: styles.cursorNesw,
  sw: styles.cursorNesw,
  n: styles.cursorNs,
  s: styles.cursorNs,
  e: styles.cursorEw,
  w: styles.cursorEw,
};

export interface ConsoleViewProps {
  layout: ConsoleJson;
  displays: ConsoleComponentDisplay[];
  mode: ConsoleMode;
  selectedIndex: number | null;
  /** ドラッグ中の部品の矩形（動かした後のプレビュー）。project はポインタを離すまで変えない */
  preview: { index: number; rect: ConsoleRect } | null;
  rootCircuit: Circuit;
  rootCells: CellStateMap;
  svgRef: React.RefObject<SVGSVGElement>;
  /** 編集モード: 部品の上でポインタを押した（選択・移動の開始） */
  onComponentPointerDown?: (index: number, e: React.PointerEvent) => void;
  /** 編集モード: ハンドルの上でポインタを押した（リサイズの開始） */
  onHandlePointerDown?: (
    index: number,
    handle: ResizeHandle,
    e: React.PointerEvent
  ) => void;
  /** 何もない所でポインタを押した（選択の解除） */
  onBackgroundPointerDown?: (e: React.PointerEvent) => void;
  onPointerMove?: (e: React.PointerEvent) => void;
  onPointerUp?: (e: React.PointerEvent) => void;
  /** ポインタのキャンセル・pointer capture の喪失（ドラッグをやめ、確定しない） */
  onPointerCancel?: () => void;
  /** 操作モード: コンソールボタンを押す・離す */
  onPress?: (ref: ButtonRef) => void;
  onRelease?: (ref: ButtonRef) => void;
}

/**
 * ConsoleView — コンソールの SVG。viewBox = ビューポート・preserveAspectRatio="xMidYMid meet" で、
 * 仕様どおり一様に拡大縮小し中央に置く。部品は components の順に描く（後ろが上。クリックは上の部品に届く）。
 * 線の太さは non-scaling-stroke で、ハンドル・文字の大きさは倍率から逆算して画面のピクセルで一定にする
 */
export function ConsoleView({
  layout,
  displays,
  mode,
  selectedIndex,
  preview,
  rootCircuit,
  rootCells,
  svgRef,
  onComponentPointerDown,
  onHandlePointerDown,
  onBackgroundPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onPress,
  onRelease,
}: ConsoleViewProps): React.ReactNode {
  const hatchId = `${useId().replace(/[^a-zA-Z0-9_-]/g, '')}-console-hatch`;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const edit = mode === 'edit';
  const operate = mode === 'operate';

  useEffect(() => {
    const el = svgRef.current;
    // jsdom など ResizeObserver のない環境では、既定の倍率で描く
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      setSize({ width: rect.width, height: rect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [svgRef]);

  // ビューポートが不正（検証の問題として出す）なら、描けるだけの大きさにする
  const viewport: [number, number] = isValidViewport(layout.viewport)
    ? layout.viewport
    : [1, 1];
  const measured = Math.min(
    size.width / viewport[0],
    size.height / viewport[1]
  );
  const scale =
    Number.isFinite(measured) && measured > 0
      ? measured
      : CONSOLE_FALLBACK_SCALE;
  const components = layout.components ?? [];
  const rectOf = (index: number): ConsoleRect => {
    if (preview && preview.index === index) return preview.rect;
    const c = components[index];
    return { pos: c.pos, size: c.size };
  };
  const selected =
    edit && selectedIndex !== null && components[selectedIndex]
      ? rectOf(selectedIndex)
      : null;
  const handle = CONSOLE_HANDLE_PX / scale;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${viewport[0]} ${viewport[1]}`}
      preserveAspectRatio="xMidYMid meet"
      className={styles.view}
      data-console-view={mode}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onLostPointerCapture={onPointerCancel}
    >
      <defs>
        <pattern
          id={hatchId}
          width={CONSOLE_HATCH_PX / scale}
          height={CONSOLE_HATCH_PX / scale}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line
            x1={0}
            y1={0}
            x2={0}
            y2={CONSOLE_HATCH_PX / scale}
            className={styles.hatch}
          />
        </pattern>
      </defs>
      <rect
        x={0}
        y={0}
        width={viewport[0]}
        height={viewport[1]}
        className={cx(styles.viewport, edit && styles.viewportEdit)}
        data-console-background=""
        onPointerDown={onBackgroundPointerDown}
      />
      {components.map((c, index) => {
        const display = displays[index];
        if (!display) return null;
        const rect = rectOf(index);
        const shown = { ...c, pos: rect.pos, size: rect.size };
        const name = describeComponent(index, c);
        const hasProblem = display.problems.length > 0;
        const frameProps: React.SVGProps<SVGGElement> = {
          'data-console-component': index,
          'data-console-kind': c.type,
          'aria-invalid': hasProblem || undefined,
          ...(edit && {
            className: styles.selectable,
            onPointerDown: (e: React.PointerEvent) =>
              onComponentPointerDown?.(index, e),
          }),
          // 操作モードでは light と window はクリックを受けず、下の部品へ透過する（仕様）
          ...(operate && c.type !== 'button' && { pointerEvents: 'none' }),
        } as React.SVGProps<SVGGElement>;
        return (
          <React.Fragment key={index}>
            <ConsoleComponentView
              component={shown}
              display={display}
              operate={operate}
              scale={scale}
              hatchId={hatchId}
              frameProps={frameProps}
              name={name}
              rootCircuit={rootCircuit}
              rootCells={rootCells}
              onPress={onPress}
              onRelease={onRelease}
            />
            {hasProblem && (
              <rect
                x={rect.pos[0]}
                y={rect.pos[1]}
                width={rect.size[0]}
                height={rect.size[1]}
                className={styles.problem}
                pointerEvents="none"
              />
            )}
          </React.Fragment>
        );
      })}
      {selected && selectedIndex !== null && (
        <g data-console-selection={selectedIndex}>
          <rect
            x={selected.pos[0]}
            y={selected.pos[1]}
            width={selected.size[0]}
            height={selected.size[1]}
            className={styles.selection}
            pointerEvents="none"
          />
          {RESIZE_HANDLES.map((h) => {
            const [rx, ry] = HANDLE_POSITION[h];
            return (
              <rect
                key={h}
                x={selected.pos[0] + selected.size[0] * rx - handle / 2}
                y={selected.pos[1] + selected.size[1] * ry - handle / 2}
                width={handle}
                height={handle}
                className={cx(styles.handle, HANDLE_CURSOR_CLASS[h])}
                data-console-handle={h}
                onPointerDown={(e) =>
                  onHandlePointerDown?.(selectedIndex, h, e)
                }
              />
            );
          })}
        </g>
      )}
    </svg>
  );
}
