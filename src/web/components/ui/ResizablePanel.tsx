import React, { useRef, useState } from 'react';
import styles from './ResizablePanel.module.scss';

/** 領域が画面のどちら側にあるか。start は左（境界は右端）、end は右（境界は左端） */
export type ResizablePanelSide = 'start' | 'end';

/** 側ごとの境界のハンドルの位置のクラス */
export const RESIZABLE_PANEL_SIDE_CLASS: Record<
  ResizablePanelSide,
  string | undefined
> = {
  start: styles.handleStart,
  end: styles.handleEnd,
};

/** 矢印キー 1 回で変える幅（px） */
const KEYBOARD_STEP = 16;

export interface ResizablePanelProps {
  side: ResizablePanelSide;
  initialWidth: number;
  minWidth: number;
  maxWidth: number;
  /** 境界のハンドルの名前（「回路一覧の幅」など） */
  handleLabel: string;
  /** 幅いっぱいに広げて描く中身（サイドバー・Inspector） */
  children: React.ReactNode;
}

/** ドラッグ中の起点（押下した位置と、そのときの幅） */
interface DragOrigin {
  pointerId: number;
  clientX: number;
  width: number;
}

/**
 * ResizablePanel — 左右の領域を、内側の境界のドラッグ（または矢印キー）で幅を変えられるようにする枠。
 * 幅はこの枠の中だけの状態で、保存はしない
 */
export function ResizablePanel({
  side,
  initialWidth,
  minWidth,
  maxWidth,
  handleLabel,
  children,
}: ResizablePanelProps): React.ReactNode {
  const [width, setWidth] = useState(initialWidth);
  // ドラッグ中の表示（:active は preventDefault・pointer capture の下で外れるブラウザがあるため、状態で持つ）
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<DragOrigin | null>(null);
  const clamp = (w: number) => Math.min(maxWidth, Math.max(minWidth, w));
  // 境界が右へ動いたときの幅の増減。左の領域は広がり、右の領域は狭まる
  const direction = side === 'start' ? 1 : -1;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    // 文字列の選択が始まらないようにする
    e.preventDefault();
    // jsdom には setPointerCapture がない
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { pointerId: e.pointerId, clientX: e.clientX, width };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragRef.current;
    if (origin === null || origin.pointerId !== e.pointerId) return;
    setWidth(clamp(origin.width + direction * (e.clientX - origin.clientX)));
  };

  // pointerup / pointercancel に加えて lostpointercapture でも終える。
  // ウィンドウの切り替えなどで capture だけが外れると、ボタンを離した後の hover でも幅が変わり続けるため
  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const next = {
      ArrowRight: width + direction * KEYBOARD_STEP,
      ArrowLeft: width - direction * KEYBOARD_STEP,
      Home: minWidth,
      End: maxWidth,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setWidth(clamp(next));
  };

  return (
    <div className={styles.panel} style={{ width }}>
      <div className={styles.content}>{children}</div>
      <div
        role="separator"
        aria-label={handleLabel}
        aria-orientation="vertical"
        aria-valuenow={width}
        aria-valuemin={minWidth}
        aria-valuemax={maxWidth}
        tabIndex={0}
        data-dragging={dragging || undefined}
        className={`${styles.handle} ${RESIZABLE_PANEL_SIDE_CLASS[side] ?? ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onKeyDown={handleKeyDown}
      />
    </div>
  );
}
