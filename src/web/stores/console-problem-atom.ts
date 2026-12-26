import { atom } from 'jotai';
import type { ConsoleProblem } from '../types/console';
import { validateConsoles } from '../services/console-validator';
import { projectAtom } from './projectAtom';

/**
 * コンソールの問題の一覧。project の構造をたどるだけで軽いので、回路の検証（core を呼ぶので debounce している）と違い
 * 同期の派生にする。問題パネル・実行の可否には入れない（コンソールの問題があっても開始できる）
 */
export const consoleProblemsAtom = atom<ConsoleProblem[]>((get) =>
  validateConsoles(get(projectAtom))
);
