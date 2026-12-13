import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { describe, it, expect } from 'vitest';
import type { CircuitJson } from 'lgcell2-core';
import { useProjectValidation } from '../../../web/hooks/use-project-validation';
import { projectAtom } from '../../../web/stores/projectAtom';
import { problemsAtom } from '../../../web/stores/problem-atom';
import type { CircuitProblem } from '../../../web/types/circuit';
import { CircuitValidatorStub } from '../fixtures/circuit-validator-stub';
import { manualTimer } from '../fixtures/manual-timer';

const problem: CircuitProblem = {
  circuit: { main: true },
  code: 'self-loop',
  message: '自分自身へのワイヤがあります',
  pos: { x: 0, y: 0 },
};

function setup() {
  const store = createStore();
  const validator = new CircuitValidatorStub([problem]);
  const timer = manualTimer();
  renderHook(() => useProjectValidation(validator, timer), {
    wrapper: ({ children }: React.PropsWithChildren) => (
      <Provider store={store}>{children}</Provider>
    ),
  });
  return { store, validator, timer };
}

describe('useProjectValidation', () => {
  it('待ち時間の後に検証し、結果を problemsAtom に書く', () => {
    const { store, validator, timer } = setup();
    expect(validator.validatedProjects).toHaveLength(0);

    act(() => timer.flush());

    expect(validator.validatedProjects).toEqual([store.get(projectAtom)]);
    expect(store.get(problemsAtom)).toEqual([problem]);
  });

  it('待ち時間の間に編集が続けば、最後のプロジェクトだけを検証する', () => {
    const { store, validator, timer } = setup();
    const edits: CircuitJson[] = [
      { wires: [] },
      { wires: [{ src: [0, 0], dst: [1, 0], kind: 'positive' }] },
    ];
    for (const project of edits) {
      act(() => store.set(projectAtom, project));
    }
    expect(timer.pending()).toBe(1);

    act(() => timer.flush());

    expect(validator.validatedProjects).toEqual([edits[1]]);
  });
});
