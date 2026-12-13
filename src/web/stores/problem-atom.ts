import { atom } from 'jotai';
import type { CircuitProblem } from '../types/circuit';

/** 直近の検証結果。useProjectValidation だけが書く */
export const problemsAtom = atom<CircuitProblem[]>([]);
