import { useCallback, useState } from 'react';
import type React from 'react';
import type { ConsoleComponentJson } from 'lgcell2-core';
import {
  clientToConsole,
  moveRect,
  resizeRect,
  type ConsoleRect,
  type ResizeHandle,
  type Vec2,
} from '../utils/console-geometry';

/**
 * ドラッグを始めるまでのポインタの移動量（画面のピクセル）。選択のためのクリックの揺れで部品が刻みにスナップして
 * 動き、確定されないようにする
 */
export const CONSOLE_DRAG_THRESHOLD_PX = 3;

/** ポインタが開始点から閾値を超えて動いたか（画面の座標） */
export function exceedsDragThreshold(startClient: Vec2, client: Vec2): boolean {
  return (
    Math.hypot(client[0] - startClient[0], client[1] - startClient[1]) >=
    CONSOLE_DRAG_THRESHOLD_PX
  );
}

/** ドラッグ中の状態（移動・リサイズ） */
export interface ConsoleDrag {
  index: number;
  /** ドラッグを始めたときの部品。確定の時点で同じ部品がその添字にあるかを確かめる */
  component: ConsoleComponentJson;
  /** ポインタを押した位置（画面の座標）。閾値を超えるまではプレビューを動かさない */
  startClient: Vec2;
  /** 閾値を超えて動いたか */
  moved: boolean;
  /** null なら移動、あればそのハンドルのリサイズ */
  handle: ResizeHandle | null;
  /** ポインタを押した位置（コンソールの座標） */
  start: Vec2;
  /** ドラッグを始めたときの部品の矩形 */
  origin: ConsoleRect;
  /** 今のプレビュー */
  preview: ConsoleRect;
}

/**
 * ポインタが point に来たときのプレビュー。移動は矩形を、リサイズはハンドルの辺を、刻み（null ならなし）に丸める。
 * ビューポートの端と最小の大きさで止める
 */
export function dragPreview(
  drag: Pick<ConsoleDrag, 'handle' | 'start' | 'origin'>,
  point: Vec2,
  viewport: Vec2,
  step: number | null
): ConsoleRect {
  const delta: Vec2 = [point[0] - drag.start[0], point[1] - drag.start[1]];
  return drag.handle === null
    ? moveRect(viewport, drag.origin, delta, step)
    : resizeRect(viewport, drag.origin, drag.handle, delta, step);
}

/** 矩形が同じか */
function sameRect(a: ConsoleRect, b: ConsoleRect): boolean {
  return (
    a.pos[0] === b.pos[0] &&
    a.pos[1] === b.pos[1] &&
    a.size[0] === b.size[0] &&
    a.size[1] === b.size[1]
  );
}

export interface UseConsoleDragParams {
  svgRef: React.RefObject<SVGSVGElement>;
  viewport: Vec2;
  /** スナップの刻み（null ならなし）。ドラッグ中に Alt を押している間はスナップしない */
  snapStep: number | null;
  /**
   * ポインタを離したときに 1 回だけ呼ぶ。動いていなければ呼ばない。
   * component はドラッグを始めたときの部品（呼び出し側が同じ部品かを確かめる）
   */
  onCommit: (
    index: number,
    component: ConsoleComponentJson,
    rect: ConsoleRect
  ) => void;
}

/**
 * ConsoleView のポインタのドラッグ（移動・リサイズ）の状態。プレビューだけを持ち、
 * ポインタを離したときに 1 回だけ onCommit する（ドラッグ中に project を書き換えて検証を走らせ続けない）
 */
export function useConsoleDrag({
  svgRef,
  viewport,
  snapStep,
  onCommit,
}: UseConsoleDragParams): {
  drag: ConsoleDrag | null;
  begin: (
    index: number,
    handle: ResizeHandle | null,
    component: ConsoleComponentJson,
    e: React.PointerEvent
  ) => void;
  onPointerMove: (e: React.PointerEvent) => void;
  onPointerUp: (e: React.PointerEvent) => void;
  /** ドラッグをやめる（確定しない）。pointercancel・lostpointercapture・部品の削除などで呼ぶ */
  cancel: () => void;
} {
  const [drag, setDrag] = useState<ConsoleDrag | null>(null);

  const pointOf = useCallback(
    (e: { clientX: number; clientY: number }): Vec2 | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      return clientToConsole(
        svg.getBoundingClientRect(),
        viewport,
        e.clientX,
        e.clientY
      );
    },
    [svgRef, viewport]
  );

  const begin = useCallback(
    (
      index: number,
      handle: ResizeHandle | null,
      component: ConsoleComponentJson,
      e: React.PointerEvent
    ) => {
      const start = pointOf(e);
      // 表示領域の大きさが測れない（jsdom など）ならドラッグしない（矢印キー・Inspector で動かす）
      if (!start) return;
      // jsdom には setPointerCapture がない
      svgRef.current?.setPointerCapture?.(e.pointerId);
      const origin = { pos: component.pos, size: component.size };
      setDrag({
        index,
        component,
        startClient: [e.clientX, e.clientY],
        moved: false,
        handle,
        start,
        origin,
        preview: origin,
      });
    },
    [pointOf, svgRef]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!drag) return;
      // ボタンを離した後の移動（pointerup を取りこぼした）ではドラッグを続けない
      if (e.buttons === 0) {
        setDrag(null);
        return;
      }
      if (
        !drag.moved &&
        !exceedsDragThreshold(drag.startClient, [e.clientX, e.clientY])
      ) {
        return;
      }
      const point = pointOf(e);
      if (!point) return;
      const preview = dragPreview(
        drag,
        point,
        viewport,
        e.altKey ? null : snapStep
      );
      setDrag((prev) => (prev ? { ...prev, moved: true, preview } : prev));
    },
    [drag, pointOf, viewport, snapStep]
  );

  const onPointerUp = useCallback(() => {
    if (!drag) return;
    setDrag(null);
    if (drag.moved && !sameRect(drag.preview, drag.origin)) {
      onCommit(drag.index, drag.component, drag.preview);
    }
  }, [drag, onCommit]);

  const cancel = useCallback(() => setDrag(null), []);

  return { drag, begin, onPointerMove, onPointerUp, cancel };
}
