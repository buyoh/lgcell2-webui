import type React from 'react';

/** 押す・離すのキー */
function isActivationKey(key: string): boolean {
  return key === 'Enter' || key === ' ';
}

/**
 * 押して使うボタン（グリッドの UI パーツのボタン・コンソールボタン）の、ポインタとキーボードのイベントの props。
 * フックではない関数で、SVG 要素に展開する。
 * - pointer capture で、押したまま要素の外に出ても離すまで押下を保つ
 * - Enter / Space で押す・離す（キーリピートは無視）
 * - フォーカスが外れたら離す（キーを押したままフォーカスが移ると keyup が届かず、push が true のまま残るため）
 * - 左ボタンの mousedown / click を親に流さない（矩形選択・パン・選択の解除を起こさない）。中ボタンは止めない
 */
export function pressHandlers(
  onPress: () => void,
  onRelease: () => void
): React.SVGProps<SVGGElement> {
  return {
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      // jsdom には setPointerCapture がない
      e.currentTarget.setPointerCapture?.(e.pointerId);
      onPress();
    },
    onPointerUp: onRelease,
    onPointerCancel: onRelease,
    onLostPointerCapture: onRelease,
    onMouseDown: (e) => {
      if (e.button === 0) e.stopPropagation();
    },
    onClick: (e) => e.stopPropagation(),
    onKeyDown: (e) => {
      if (!isActivationKey(e.key)) return;
      e.preventDefault(); // Space によるスクロールを防ぐ
      e.stopPropagation();
      if (!e.repeat) onPress();
    },
    onKeyUp: (e) => {
      if (!isActivationKey(e.key)) return;
      e.stopPropagation();
      onRelease();
    },
    onBlur: onRelease,
  };
}
