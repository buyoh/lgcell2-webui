import type { CircuitJson } from 'lgcell2-core';
import type { CircuitValidator } from '../../../web/services/circuit-validator';
import type { CircuitProblem } from '../../../web/types/circuit';

/** テスト用の検証。固定の問題を返し、呼び出しを記録する */
export class CircuitValidatorStub implements CircuitValidator {
  readonly validatedProjects: CircuitJson[] = [];

  constructor(private problems: CircuitProblem[] = []) {}

  /** 以降の validate が返す問題を差し替える */
  setProblems(problems: CircuitProblem[]): void {
    this.problems = problems;
  }

  validate(project: CircuitJson): CircuitProblem[] {
    this.validatedProjects.push(project);
    return this.problems;
  }
}
