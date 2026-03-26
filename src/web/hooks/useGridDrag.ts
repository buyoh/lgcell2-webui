import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

interface Offset {
  x: number;
  y: number;
}

interface DragState {
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
}

export interface UseGridDragResult {
  offset: Offset;
  isDragging: boolean;
  adjustOffset: (dx: number, dy: number) => void;
  handlers: {
    onMouseDown: (event: React.MouseEvent<HTMLElement>) => void;
  };
}

/** useGridDrag - グリッドのマウスドラッグによるパン操作を管理する。 */
export function useGridDrag(): UseGridDragResult {
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStateRef = useRef<DragState | null>(null);

  const handleMouseMove = useCallback((event: MouseEvent) => {
    const dragState = dragStateRef.current;
    if (!dragState) {
      return;
    }

    const deltaX = event.clientX - dragState.startX;
    const deltaY = event.clientY - dragState.startY;

    setOffset({
      x: dragState.offsetX - deltaX,
      y: dragState.offsetY - deltaY,
    });
  }, []);

  const handleMouseUp = useCallback(() => {
    dragStateRef.current = null;
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (!isDragging) {
      return;
    }

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [handleMouseMove, handleMouseUp, isDragging]);

  const onMouseDown = useCallback((event: React.MouseEvent<HTMLElement>) => {
    if (event.button !== 2) return; // 右クリックのみドラッグ開始
    event.preventDefault();
    dragStateRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      offsetX: offset.x,
      offsetY: offset.y,
    };
    setIsDragging(true);
  }, [offset.x, offset.y]);

  const adjustOffset = useCallback((dx: number, dy: number) => {
    setOffset((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
  }, []);

  return {
    offset,
    isDragging,
    adjustOffset,
    handlers: {
      onMouseDown,
    },
  };
}
