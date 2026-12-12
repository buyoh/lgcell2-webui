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

afterAll(() => {
  reactActGlobal.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
});
