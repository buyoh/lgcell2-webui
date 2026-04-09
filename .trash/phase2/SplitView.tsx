import React, { useCallback, useRef, useState, useEffect } from 'react';
import type { LayoutNode, PanelId } from '../types/circuit';
import './styles/splitView.scss';

export interface SplitViewProps {
  layout: LayoutNode;
  renderPane: (panelId: PanelId) => React.ReactNode;
  onRatioChange?: (panelId: PanelId, ratio: number) => void;
}

/** SplitView — レイアウトツリーを再帰的にレンダリングするコンポーネント */
export function SplitView({
  layout,
  renderPane,
  onRatioChange,
}: SplitViewProps): React.ReactNode {
  if (layout.type === 'pane') {
    return (
      <div className="split-view__pane">
        {renderPane(layout.panelId)}
      </div>
    );
  }

  const { direction, ratio, first, second } = layout;
  const isHorizontal = direction === 'horizontal';

  return (
    <SplitContainer
      direction={direction}
      ratio={ratio}
      first={first}
      second={second}
      renderPane={renderPane}
      onRatioChange={onRatioChange}
      isHorizontal={isHorizontal}
    />
  );
}

interface SplitContainerProps {
  direction: 'horizontal' | 'vertical';
  ratio: number;
  first: LayoutNode;
  second: LayoutNode;
  renderPane: (panelId: PanelId) => React.ReactNode;
  onRatioChange?: (panelId: PanelId, ratio: number) => void;
  isHorizontal: boolean;
}

/** 分割コンテナ（ドラッグハンドルを含む） */
function SplitContainer({
  direction,
  ratio,
  first,
  second,
  renderPane,
  onRatioChange,
  isHorizontal,
}: SplitContainerProps): React.ReactNode {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [localRatio, setLocalRatio] = useState(ratio);
  // BUG FIX: localRatio を useRef でも保持する。
  // 原因: useEffect の依存配列に localRatio が含まれていたため、
  //   mousemove のたびにイベントリスナーの付け外しが発生していた。
  // 解決: ref で最新値を保持し、useEffect の依存配列から localRatio を除外する。
  const localRatioRef = useRef(ratio);

  useEffect(() => {
    setLocalRatio(ratio);
    localRatioRef.current = ratio;
  }, [ratio]);

  // ドラッグで first 側のペインの panelId を探す（ratio更新に使用）
  const firstPanelId = findFirstPanelId(first);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  useEffect(() => {
    if (!dragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      let newRatio: number;
      if (isHorizontal) {
        newRatio = (e.clientX - rect.left) / rect.width;
      } else {
        newRatio = (e.clientY - rect.top) / rect.height;
      }
      newRatio = Math.max(0.1, Math.min(0.9, newRatio));
      localRatioRef.current = newRatio;
      setLocalRatio(newRatio);
    };

    const handleMouseUp = () => {
      setDragging(false);
      if (onRatioChange && firstPanelId) {
        onRatioChange(firstPanelId, localRatioRef.current);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [dragging, isHorizontal, onRatioChange, firstPanelId]);

  const firstStyle = isHorizontal
    ? { width: `${localRatio * 100}%`, height: '100%' }
    : { height: `${localRatio * 100}%`, width: '100%' };

  const secondStyle = isHorizontal
    ? { width: `${(1 - localRatio) * 100}%`, height: '100%' }
    : { height: `${(1 - localRatio) * 100}%`, width: '100%' };

  return (
    <div
      ref={containerRef}
      className={`split-view__container split-view__container--${direction}`}
    >
      <div className="split-view__child" style={firstStyle}>
        <SplitView layout={first} renderPane={renderPane} onRatioChange={onRatioChange} />
      </div>
      <div
        className={`split-view__handle split-view__handle--${direction} ${dragging ? 'split-view__handle--dragging' : ''}`}
        onMouseDown={handleMouseDown}
      />
      <div className="split-view__child" style={secondStyle}>
        <SplitView layout={second} renderPane={renderPane} onRatioChange={onRatioChange} />
      </div>
    </div>
  );
}

function findFirstPanelId(node: LayoutNode): PanelId | null {
  if (node.type === 'pane') return node.panelId;
  return findFirstPanelId(node.first);
}
