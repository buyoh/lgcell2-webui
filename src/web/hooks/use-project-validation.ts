import { useEffect } from 'react';
import { useAtomValue, useSetAtom } from 'jotai';
import type { CircuitValidator } from '../services/circuit-validator';
import { problemsAtom } from '../stores/problem-atom';
import { projectAtom } from '../stores/projectAtom';

/** 検証を走らせるまでの待ち時間（ms）。編集が続く間は検証しない */
export const VALIDATION_DEBOUNCE_MS = 300;

/** debounce に使うタイマー。テストでは実時間を待たない実装に差し替える */
export interface ValidationTimer {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** 実時間のタイマー */
export const realTimer: ValidationTimer = {
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle) =>
    globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** projectAtom が変わるたびに（debounce 後）validator.validate を実行し、problemsAtom に書く */
export function useProjectValidation(
  validator: CircuitValidator,
  timer: ValidationTimer = realTimer
): void {
  const project = useAtomValue(projectAtom);
  const setProblems = useSetAtom(problemsAtom);

  useEffect(() => {
    const handle = timer.setTimeout(() => {
      setProblems(validator.validate(project));
    }, VALIDATION_DEBOUNCE_MS);
    return () => timer.clearTimeout(handle);
  }, [project, validator, timer, setProblems]);
}
