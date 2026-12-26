import { describe, it, expect } from 'vitest';
import {
  MIN_CONSOLE_COMPONENT_SIZE,
  checkComponentRect,
  clampRect,
  clientToConsole,
  moveRect,
  resizeRect,
  snapValue,
} from './console-geometry';

describe('clientToConsole', () => {
  it('横長の表示領域: 左右に余白を取って中央に置いた座標に変換する', () => {
    // 表示 400×100、ビューポート 16×8 → 倍率 12.5、幅 200、左の余白 100
    const rect = { left: 10, top: 20, width: 400, height: 100 };
    expect(clientToConsole(rect, [16, 8], 110, 20)).toEqual([0, 0]);
    expect(clientToConsole(rect, [16, 8], 310, 120)).toEqual([16, 8]);
  });

  it('縦長の表示領域: 上下に余白を取る', () => {
    // 表示 100×400、ビューポート 10×10 → 倍率 10、上の余白 150
    const rect = { left: 0, top: 0, width: 100, height: 400 };
    expect(clientToConsole(rect, [10, 10], 50, 200)).toEqual([5, 5]);
  });

  it('表示領域が空なら null', () => {
    const rect = { left: 0, top: 0, width: 0, height: 0 };
    expect(clientToConsole(rect, [10, 10], 0, 0)).toBeNull();
  });
});

describe('snapValue', () => {
  it('刻みの倍数に丸め、実数の和の誤差を残さない', () => {
    expect(snapValue(0.1 + 0.2, null)).toBe(0.3);
    expect(snapValue(1.26, 0.25)).toBe(1.25);
    expect(snapValue(0.74, 0.5)).toBe(0.5);
  });
});

describe('checkComponentRect', () => {
  it('ちょうど端は収まり、ε を超えてはみ出すとエラー', () => {
    expect(checkComponentRect([0.3, 1], [0.1, 0], [0.2, 1])).toBeNull();
    expect(checkComponentRect([16, 9], [14, 0], [2 + 16 * 1e-8, 1])).toBe(
      'console-component-out-of-viewport'
    );
  });

  it('負の位置・正でない大きさ・有限でない値は矩形のエラー', () => {
    expect(checkComponentRect([16, 9], [-1, 0], [1, 1])).toBe(
      'invalid-console-component-rect'
    );
    expect(checkComponentRect([16, 9], [0, 0], [0, 1])).toBe(
      'invalid-console-component-rect'
    );
    expect(checkComponentRect([16, 9], [0, Number.NaN], [1, 1])).toBe(
      'invalid-console-component-rect'
    );
  });
});

describe('clampRect / moveRect', () => {
  it('はみ出す矩形をビューポートに収める', () => {
    expect(clampRect([16, 9], { pos: [15, -1], size: [4, 20] })).toEqual({
      pos: [12, 0],
      size: [4, 9],
    });
  });

  it('移動はビューポートの端で止まり、刻みに丸める', () => {
    const rect = {
      pos: [1, 1] as [number, number],
      size: [2, 2] as [number, number],
    };
    expect(moveRect([16, 9], rect, [20, -5])).toEqual({
      pos: [14, 0],
      size: [2, 2],
    });
    expect(moveRect([16, 9], rect, [0.3, 0.2], 0.5)).toEqual({
      pos: [1.5, 1],
      size: [2, 2],
    });
  });
});

describe('resizeRect', () => {
  const rect = {
    pos: [2, 2] as [number, number],
    size: [4, 4] as [number, number],
  };

  it('反対側の辺を固定し、ビューポートの端で止める', () => {
    expect(resizeRect([16, 9], rect, 'se', [20, 20])).toEqual({
      pos: [2, 2],
      size: [14, 7],
    });
    expect(resizeRect([16, 9], rect, 'nw', [-10, -10])).toEqual({
      pos: [0, 0],
      size: [6, 6],
    });
  });

  it('最小の大きさより小さくしない（辺のハンドルは 1 軸だけ動かす）', () => {
    expect(resizeRect([16, 9], rect, 'e', [-10, 5])).toEqual({
      pos: [2, 2],
      size: [MIN_CONSOLE_COMPONENT_SIZE, 4],
    });
    expect(resizeRect([16, 9], rect, 'n', [3, 10])).toEqual({
      pos: [2, 6 - MIN_CONSOLE_COMPONENT_SIZE],
      size: [4, MIN_CONSOLE_COMPONENT_SIZE],
    });
  });
});
