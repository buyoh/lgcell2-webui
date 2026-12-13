import { afterAll, afterEach, beforeAll } from 'vitest';
import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

// @testing-library/react は beforeAll / afterAll / afterEach がグローバルに存在する
// 場合のみ、(1) IS_REACT_ACT_ENVIRONMENT の有効化 と (2) 自動 cleanup を登録する。
// globals: false ではどちらも働かないため、Jest 時代と同じ挙動になるよう明示的に登録する。
const reactActGlobal = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let previousActEnvironment: boolean | undefined;

beforeAll(() => {
  previousActEnvironment = reactActGlobal.IS_REACT_ACT_ENVIRONMENT;
  reactActGlobal.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  cleanup();
});

// jsdom（26.1.0）には PointerEvent がない。fireEvent.pointerDown は Event で代用され、button が undefined になるため、
// MouseEvent を継承した最小の PointerEvent を定義する（実装の側は button === 0 の判定を緩めない）
if (typeof window !== 'undefined' && !('PointerEvent' in window)) {
  class PointerEventPolyfill extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    readonly isPrimary: boolean;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.pointerType = init.pointerType ?? 'mouse';
      this.isPrimary = init.isPrimary ?? true;
    }
  }
  Object.defineProperty(window, 'PointerEvent', {
    value: PointerEventPolyfill,
    configurable: true,
    writable: true,
  });
}

afterAll(() => {
  reactActGlobal.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
});
