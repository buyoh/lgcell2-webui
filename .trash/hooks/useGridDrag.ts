import { useAtom } from 'jotai';
import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';
import { viewportOffsetAtom } from '../stores/viewportAtom';
import { usePaneAtoms } from './PaneAtomsContext';

interface DragState {
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
}

const DRAG_THRESHOLD = 5; // px

export interface UseGridDragResult {
  isDragging: boolean;
  /** 直前のshift+左ドラッグがドラッグだったかどうか */
  didDrag: boolean;
  handlers: {
    onMouseDown: (event: React.MouseEvent<HTMLElement>) => void;
  };
}

/** useGridDrag - グリッドのマウスドラッグによるパン操作を管理する。 */
export function useGridDrag(): UseGridDragResult {
  const paneAtoms = usePaneAtoms();
  const offsetAtom = paneAtoms?.viewportOffsetAtom ?? viewportOffsetAtom;
  const [offset, setOffset] = useAtom(offsetAtom);
  const [isDragging, setIsDragging] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const dragStateRef = useRef<DragState | null>(null);
  const pendingDragRef = useRef<DragState | null>(null);
  const [didDrag, setDidDrag] = useState(false);

  const handleMouseMove = useCallback((event: MouseEvent) => {
    const pending = pendingDragRef.current;
    if (!pending) return;

    const dx = event.clientX - pending.startX;
    const dy = event.clientY - pending.startY;

    if (!dragStateRef.current && Math.sqrt(dx * dx + dy * dy) < DRAG_THRESHOLD) {
      return; // まだ閾値に達していない
    }

    if (!dragStateRef.current) {
      setIsDragging(true);
      dragStateRef.current = pending;
    }

    setOffset({
      x: pending.offsetX - dx,
      y: pending.offsetY - dy,
    });
  }, [setOffset]);

  const handleMouseUp = useCallback(() => {
    const wasDragging = dragStateRef.current !== null;
    pendingDragRef.current = null;
    dragStateRef.current = null;
    setIsDragging(false);
    setIsPending(false);

    setDidDrag(wasDragging);
  }, []);

  useEffect(() => {
    if (!isPending && !isDragging) {
      return;
    }

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [handleMouseMove, handleMouseUp, isDragging, isPending]);

  const onMouseDown = useCallback((event: React.MouseEvent<HTMLElement>) => {
    if (event.button !== 0 || !event.shiftKey) return; // shift+左クリックのみドラッグ開始
    event.preventDefault();
    pendingDragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      offsetX: offset.x,
      offsetY: offset.y,
    };
    setIsPending(true);
    // すぐにドラッグ状態にしない — 閾値判定は mousemove で行う
  }, [offset.x, offset.y]);

  return {
    isDragging,
    didDrag,
    handlers: {
      onMouseDown,
    },
  };
}
