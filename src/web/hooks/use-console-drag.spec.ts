import { describe, it, expect } from 'vitest';
import { dragPreview, exceedsDragThreshold } from './use-console-drag';

const origin = {
  pos: [2, 2] as [number, number],
  size: [4, 2] as [number, number],
};

describe('dragPreview', () => {
  it('移動: ポインタの移動量だけ動かし、刻みに丸める', () => {
    const drag = { handle: null, start: [3, 3] as [number, number], origin };
    expect(dragPreview(drag, [4.3, 3.1], [16, 9], 0.5)).toEqual({
      pos: [3.5, 2],
      size: [4, 2],
    });
    // スナップなし（Alt を押している間）
    expect(dragPreview(drag, [4.3, 3.1], [16, 9], null)).toEqual({
      pos: [3.3, 2.1],
      size: [4, 2],
    });
  });

  it('リサイズ: ハンドルの辺だけを動かし、ビューポートの端で止める', () => {
    const drag = {
      handle: 'se' as const,
      start: [6, 4] as [number, number],
      origin,
    };
    expect(dragPreview(drag, [30, 30], [16, 9], 0.5)).toEqual({
      pos: [2, 2],
      size: [14, 7],
    });
  });
});

describe('exceedsDragThreshold', () => {
  it('閾値（3px）未満の揺れはドラッグにしない（クリックで部品をスナップさせない）', () => {
    expect(exceedsDragThreshold([10, 10], [11, 11])).toBe(false);
    expect(exceedsDragThreshold([10, 10], [13, 10])).toBe(true);
  });
});
